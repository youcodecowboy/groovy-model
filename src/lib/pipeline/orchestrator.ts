import { v4 as uuidv4 } from 'uuid';
import {
  ContextDrafterAgent,
  ContractRouterAgent,
  InterpreterAgent,
  PlannerAgent,
  CriticAgent,
  GapDetectorAgent,
  UserPrompterAgent,
  VerifierAgent,
  type ContextDrafterInput,
  type AgentConfig,
  type RouterOutput,
  type CriticInput,
  type GapDetectorInput,
  type UserPrompterInput,
  type VerifierInput,
  type InterpreterInput,
} from '../agents';
import {
  type ContextPack,
  type IntentSpec,
  type ActionPlan,
  type AssessmentReport,
  type GapReport,
  type VerificationReport,
  type Checkpoint,
  type ExecutionTrace,
  type PipelineConfig,
  type PipelineStage,
  type UserQuestions,
  type UserResponse,
  type InterpreterOutput,
  type ContractDraft,
} from '../contracts';
import {
  assembleContextBundle,
  createKnowledgeInjectedCheckpoint,
  type ContextBundle,
  type KnowledgeInjectedCheckpoint,
} from '../context';
import {
  validateMultipleDrafts,
  type MultiDraftValidationResult,
} from '../validator';
import {
  verifyDeterministically,
  type DeterministicVerificationResult,
} from '../verification';
import type { ToolInjectionBundle } from '../tools';

// Pipeline execution state
export type PipelineStatus =
  | 'running'
  | 'awaiting_input'
  | 'awaiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

// Pipeline run result
export interface PipelineRunResult {
  runId: string;
  status: PipelineStatus;
  currentStage?: PipelineStage;
  checkpoints: Checkpoint[];
  contextPack?: ContextPack;
  routerOutput?: RouterOutput;  // Contract routing result
  contextBundle?: ContextBundle;  // Assembled context for injection
  knowledgeInjected?: KnowledgeInjectedCheckpoint;  // Observability for injection
  interpreterOutput?: InterpreterOutput;  // New: ContractDraft-based output
  contractDrafts?: ContractDraft[];  // Convenience access to drafts
  intentSpec?: IntentSpec;  // Legacy: kept for compatibility with downstream stages
  assessmentReport?: AssessmentReport;
  gapReport?: GapReport;
  contractValidation?: MultiDraftValidationResult;  // Deterministic validation of all drafts
  clarifyingQuestions?: MultiDraftValidationResult['allClarifyingQuestions'];  // Generated questions
  deterministicVerification?: DeterministicVerificationResult;  // Deterministic plan verification
  toolsetIdUsed?: string;  // Which toolset was injected into Planner
  actionPlan?: ActionPlan;
  verificationReport?: VerificationReport;
  userQuestions?: UserQuestions;
  preview?: ActionPlan['preview'];
  trace: ExecutionTrace;
  error?: {
    stage: PipelineStage;
    code: string;
    message: string;
  };
}

// Pipeline input
export interface PipelineInput {
  input: string;
  context: {
    domain: 'fashion' | 'construction' | 'mro' | 'warehouse' | 'multi';
    userId: string;
    userRole: string;
    orgId?: string;
    siteId?: string;
    existingScope?: {
      campaignId?: string;
      projectId?: string;
      workflowId?: string;
    };
  };
  config?: Partial<PipelineConfig>;
  /** Optional tool bundle for constraining Planner's available tools */
  toolBundle?: ToolInjectionBundle;
}

// Default pipeline config
const DEFAULT_CONFIG: PipelineConfig = {
  model_id: 'llama-70b',
  skip_assessment: false,
  auto_approve_low_risk: false,
  max_loops: 3,
  timeout_ms: 60000,
};

/**
 * Convert InterpreterOutput to legacy IntentSpec for downstream compatibility
 * This bridges the new ContractDraft format with existing Planner/Critic/etc.
 */
function interpreterOutputToIntentSpec(
  output: InterpreterOutput,
  contextPack: ContextPack
): IntentSpec {
  // Take the primary draft (first one) as the main intent
  const primaryDraft = output.contractDrafts[0];

  return {
    intent_id: output.meta.interpretationId,
    source_event_id: contextPack.context_id,
    created_at: output.meta.createdAt,
    actor: contextPack.actor,
    domain: primaryDraft?.domain || contextPack.domain,
    scope: {},
    operations: primaryDraft
      ? [
          {
            operation_id: `op_${uuidv4()}`,
            type: primaryDraft.contractType.includes('task')
              ? 'create_structure'
              : primaryDraft.contractType.includes('update')
                ? 'update_fields'
                : primaryDraft.contractType.includes('query')
                  ? 'query'
                  : 'create_structure',
            target_type: 'task',
            parameters: primaryDraft.slotValues as Record<string, unknown>,
            priority: 'normal',
          },
        ]
      : [],
    entities: [],
    constraints: [],
    assumptions: primaryDraft
      ? primaryDraft.assumptions.map((a) => ({
          assumption_id: a.id,
          description: a.description,
          confidence: a.confidence,
          source: a.source as 'inference' | 'context' | 'domain_knowledge',
          can_be_overridden: a.canOverride,
        }))
      : [],
    open_questions: primaryDraft
      ? primaryDraft.openQuestions.map((q) => ({
          question_id: q.id,
          question: q.question,
          blocking: q.priority === 'blocking',
          suggested_answers: q.suggestedAnswers,
          default_answer: q.defaultAnswer,
          related_field: q.slot,
        }))
      : [],
    confidence: {
      score: primaryDraft?.confidence || 0.5,
      reason_codes: [],
    },
    recommended_next_step:
      primaryDraft && !primaryDraft.openQuestions.some((q) => q.priority === 'blocking')
        ? 'draft_plan'
        : 'ask_user',
    suggested_templates: [],
    raw_input: contextPack.raw_input,
    summary: output.meta.summary || 'Intent parsed from user request',
  };
}

/**
 * Pipeline Orchestrator
 * Coordinates the execution of agents through the multi-checkpoint pipeline
 */
export class PipelineOrchestrator {
  private contextDrafter: ContextDrafterAgent;
  private contractRouter: ContractRouterAgent;
  private interpreter: InterpreterAgent;
  private critic: CriticAgent;
  private gapDetector: GapDetectorAgent;
  private userPrompter: UserPrompterAgent;
  private planner: PlannerAgent;
  private verifier: VerifierAgent;
  private config: PipelineConfig;

  constructor(config?: Partial<PipelineConfig>, agentConfig?: AgentConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    const baseAgentConfig: AgentConfig = {
      modelId: this.config.model_id,
      ...agentConfig,
    };

    this.contextDrafter = new ContextDrafterAgent(baseAgentConfig);
    this.contractRouter = new ContractRouterAgent(); // No LLM config needed - uses heuristics
    this.interpreter = new InterpreterAgent(baseAgentConfig);
    this.critic = new CriticAgent(baseAgentConfig);
    this.gapDetector = new GapDetectorAgent(baseAgentConfig);
    this.userPrompter = new UserPrompterAgent(baseAgentConfig);
    this.planner = new PlannerAgent(baseAgentConfig);
    this.verifier = new VerifierAgent(baseAgentConfig);
  }

  /**
   * Run the full pipeline from input to action plan
   */
  async run(input: PipelineInput): Promise<PipelineRunResult> {
    const runId = `run_${uuidv4()}`;
    const startTime = Date.now();
    const checkpoints: Checkpoint[] = [];

    const trace: ExecutionTrace = {
      trace_id: `trace_${uuidv4()}`,
      run_id: runId,
      created_at: new Date().toISOString(),
      status: 'running',
      checkpoints: [],
    };

    try {
      // Stage 1: Context Drafting
      const contextInput: ContextDrafterInput = {
        rawInput: input.input,
        actor: {
          userId: input.context.userId,
          role: input.context.userRole,
          orgId: input.context.orgId,
        },
        domain: input.context.domain,
        siteId: input.context.siteId,
        existingScope: input.context.existingScope,
      };

      const contextResult = await this.contextDrafter.executeWithRetry(contextInput, runId);
      checkpoints.push(contextResult.checkpoint);

      if (!contextResult.success || !contextResult.output) {
        return this.buildFailedResult(runId, 'context', checkpoints, trace, contextResult.error);
      }

      const contextPack = contextResult.output;

      // Check if we should stop at this stage
      if (this.config.stop_at === 'context') {
        return this.buildResult(runId, 'completed', checkpoints, trace, {
          contextPack,
          currentStage: 'context',
        });
      }

      // Stage 1.5: Contract Routing (cheap-first, no LLM by default)
      const routerResult = await this.contractRouter.executeWithRetry(contextPack, runId);
      checkpoints.push(routerResult.checkpoint);

      if (!routerResult.success || !routerResult.output) {
        return this.buildFailedResult(runId, 'route', checkpoints, trace, routerResult.error);
      }

      const routerOutput = routerResult.output;

      // Check if we should stop at route stage
      if (this.config.stop_at === 'route') {
        return this.buildResult(runId, 'completed', checkpoints, trace, {
          contextPack,
          routerOutput,
          currentStage: 'route',
        });
      }

      // Stage 2: Interpretation (with centralized context assembly)
      const enrichedContextPack = routerOutput.enrichedContextPack;

      // Assemble context bundle for centralized injection
      const contextBundle = assembleContextBundle({
        contextPack,
        routedContractType: routerOutput.routing.primary.contractType,
        routedDomain: routerOutput.routing.primary.domain,
        routingConfidence: routerOutput.routing.primary.confidence,
        includeExamples: true,
      });

      // Create observability checkpoint for knowledge injection
      const knowledgeInjected = createKnowledgeInjectedCheckpoint(
        contextBundle,
        contextPack.domain
      );

      // Pass context bundle to interpreter for centralized injection
      const interpreterInput: InterpreterInput = {
        contextPack: enrichedContextPack,
        contextBundle,
      };
      const interpreterResult = await this.interpreter.executeWithRetry(interpreterInput, runId);
      checkpoints.push(interpreterResult.checkpoint);

      if (!interpreterResult.success || !interpreterResult.output) {
        return this.buildFailedResult(runId, 'interpret', checkpoints, trace, interpreterResult.error);
      }

      const interpreterOutput = interpreterResult.output;
      const contractDrafts = interpreterOutput.contractDrafts;

      // Convert to legacy IntentSpec for downstream stages
      const intentSpec = interpreterOutputToIntentSpec(interpreterOutput, contextPack);

      // Run deterministic contract validation on all drafts
      let contractValidation: MultiDraftValidationResult | undefined;
      if (contractDrafts.length > 0) {
        contractValidation = validateMultipleDrafts({ drafts: contractDrafts });
      }

      // Check if interpreter needs user input (has blocking questions)
      if (InterpreterAgent.needsUserInput(interpreterOutput)) {
        const userQuestions = this.buildUserQuestionsFromInterpreterOutput(interpreterOutput, intentSpec);
        return this.buildResult(runId, 'awaiting_input', checkpoints, trace, {
          contextPack,
          contextBundle,
          knowledgeInjected,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          contractValidation,
          clarifyingQuestions: contractValidation?.allClarifyingQuestions,
          userQuestions,
          currentStage: 'interpret',
        });
      }

      // Check if validation found missing required slots
      if (contractValidation && !contractValidation.allReady) {
        const userQuestions = this.buildUserQuestionsFromValidation(contractValidation, intentSpec);
        return this.buildResult(runId, 'awaiting_input', checkpoints, trace, {
          contextPack,
          contextBundle,
          knowledgeInjected,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          contractValidation,
          clarifyingQuestions: contractValidation.allClarifyingQuestions,
          userQuestions,
          currentStage: 'interpret',
        });
      }

      // Check if we should stop at this stage
      if (this.config.stop_at === 'interpret') {
        return this.buildResult(runId, 'completed', checkpoints, trace, {
          contextPack,
          contextBundle,
          knowledgeInjected,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          contractValidation,
          clarifyingQuestions: contractValidation?.allClarifyingQuestions,
          currentStage: 'interpret',
        });
      }

      // Stage 3: Assessment (if not skipped)
      let assessmentReport: AssessmentReport | undefined;
      let gapReport: GapReport | undefined;

      if (!this.config.skip_assessment) {
        const assessmentResult = await this.runAssessmentLoop(
          runId,
          contextPack,
          intentSpec,
          checkpoints
        );

        if (assessmentResult.status === 'awaiting_input') {
          return this.buildResult(runId, 'awaiting_input', checkpoints, trace, {
            contextPack,
            interpreterOutput,
            contractDrafts,
            intentSpec,
            assessmentReport: assessmentResult.assessmentReport,
            gapReport: assessmentResult.gapReport,
            userQuestions: assessmentResult.userQuestions,
            currentStage: 'prompt',
          });
        }

        if (assessmentResult.status === 'failed') {
          return this.buildFailedResult(
            runId,
            assessmentResult.failedStage || 'assess',
            checkpoints,
            trace,
            assessmentResult.error
          );
        }

        assessmentReport = assessmentResult.assessmentReport;
        gapReport = assessmentResult.gapReport;

        // Check if we should stop at assessment stage
        if (this.config.stop_at === 'assess') {
          return this.buildResult(runId, 'completed', checkpoints, trace, {
            contextPack,
            interpreterOutput,
            contractDrafts,
            intentSpec,
            assessmentReport,
            gapReport,
            currentStage: 'assess',
          });
        }
      }

      // Stage 4: Planning
      // Use ContractDrafts directly when available (preferred V2 path)
      // Fall back to legacy IntentSpec when drafts are not available
      // Include tool bundle if provided for constraining available tools
      const plannerInput = contractDrafts.length > 0
        ? { contractDrafts, contextPack, toolBundle: input.toolBundle }  // V2: Direct ContractDraft input with optional tools
        : { intentSpec, contextPack };     // Legacy: IntentSpec input

      const plannerResult = await this.planner.executeWithRetry(plannerInput, runId);
      const toolsetIdUsed = input.toolBundle?.toolset_id;
      checkpoints.push(plannerResult.checkpoint);

      if (!plannerResult.success || !plannerResult.output) {
        return this.buildFailedResult(runId, 'plan', checkpoints, trace, plannerResult.error);
      }

      const actionPlan = plannerResult.output;

      // Run deterministic verification before LLM verification
      let deterministicVerification: DeterministicVerificationResult | undefined;
      if (contractDrafts.length > 0) {
        deterministicVerification = verifyDeterministically({
          contractDrafts,
          actionPlan,
          expectedStateDiff: actionPlan.expected_state_diff,
        });
      }

      // Check if we should stop at plan stage
      if (this.config.stop_at === 'plan') {
        return this.buildResult(runId, 'completed', checkpoints, trace, {
          contextPack,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          assessmentReport,
          gapReport,
          deterministicVerification,
          toolsetIdUsed,
          actionPlan,
          preview: actionPlan.preview,
          currentStage: 'plan',
        });
      }

      // Stage 5: Verification
      const verifierInput: VerifierInput = {
        actionPlan,
        intentSpec,
        contextPack,
      };
      const verifierResult = await this.verifier.executeWithRetry(verifierInput, runId);
      checkpoints.push(verifierResult.checkpoint);

      if (!verifierResult.success || !verifierResult.output) {
        return this.buildFailedResult(runId, 'verify', checkpoints, trace, verifierResult.error);
      }

      const verificationReport = verifierResult.output;

      // Check if we should stop at verify stage
      if (this.config.stop_at === 'verify') {
        return this.buildResult(runId, 'completed', checkpoints, trace, {
          contextPack,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          assessmentReport,
          gapReport,
          deterministicVerification,
          toolsetIdUsed,
          actionPlan,
          verificationReport,
          preview: actionPlan.preview,
          currentStage: 'verify',
        });
      }

      // Check verification result
      if (VerifierAgent.isRejected(verificationReport)) {
        // Plan was rejected by verification
        return this.buildResult(runId, 'failed', checkpoints, trace, {
          contextPack,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          assessmentReport,
          gapReport,
          deterministicVerification,
          toolsetIdUsed,
          actionPlan,
          verificationReport,
          preview: actionPlan.preview,
          currentStage: 'verify',
          error: {
            stage: 'verify',
            code: 'VERIFICATION_REJECTED',
            message: verificationReport.verdict_reason,
          },
        });
      }

      if (VerifierAgent.needsHumanReview(verificationReport)) {
        // Needs human approval
        return this.buildResult(runId, 'awaiting_approval', checkpoints, trace, {
          contextPack,
          interpreterOutput,
          contractDrafts,
          intentSpec,
          assessmentReport,
          gapReport,
          deterministicVerification,
          toolsetIdUsed,
          actionPlan,
          verificationReport,
          preview: actionPlan.preview,
          currentStage: 'verify',
        });
      }

      // Check if plan requires approval based on risk
      if (PlannerAgent.requiresApproval(actionPlan)) {
        const hasCritical = actionPlan.risk_flags.some((f) => f.severity === 'critical');
        if (!this.config.auto_approve_low_risk || hasCritical) {
          return this.buildResult(runId, 'awaiting_approval', checkpoints, trace, {
            contextPack,
            interpreterOutput,
            contractDrafts,
            intentSpec,
            assessmentReport,
            gapReport,
            deterministicVerification,
            toolsetIdUsed,
            actionPlan,
            verificationReport,
            preview: actionPlan.preview,
            currentStage: 'verify',
          });
        }
      }

      // Plan is verified and approved
      const totalDuration = Date.now() - startTime;
      const totalTokens = checkpoints.reduce((sum, c) => sum + (c.token_count || 0), 0);

      trace.status = 'completed';
      trace.completed_at = new Date().toISOString();
      trace.checkpoints = checkpoints;
      trace.total_duration_ms = totalDuration;
      trace.total_tokens = totalTokens;
      trace.final_intent_spec = intentSpec;
      trace.final_action_plan = actionPlan;
      trace.final_state_diff = actionPlan.expected_state_diff;

      return {
        runId,
        status: 'completed',
        currentStage: 'verify',
        checkpoints,
        contextPack,
        interpreterOutput,
        contractDrafts,
        intentSpec,
        assessmentReport,
        gapReport,
        deterministicVerification,
        toolsetIdUsed,
        actionPlan,
        verificationReport,
        preview: actionPlan.preview,
        trace,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return this.buildFailedResult(runId, 'context', checkpoints, trace, errorMessage);
    }
  }

  /**
   * Run the assessment loop (Critic -> Gap Detector -> User Prompter)
   */
  private async runAssessmentLoop(
    runId: string,
    contextPack: ContextPack,
    intentSpec: IntentSpec,
    checkpoints: Checkpoint[]
  ): Promise<{
    status: 'success' | 'awaiting_input' | 'failed';
    assessmentReport?: AssessmentReport;
    gapReport?: GapReport;
    userQuestions?: UserQuestions;
    failedStage?: PipelineStage;
    error?: string;
  }> {
    // Run Critic
    const criticInput: CriticInput = { intentSpec, contextPack };
    const criticResult = await this.critic.executeWithRetry(criticInput, runId);
    checkpoints.push(criticResult.checkpoint);

    if (!criticResult.success || !criticResult.output) {
      return {
        status: 'failed',
        failedStage: 'assess',
        error: criticResult.error,
      };
    }

    const assessmentReport = criticResult.output;

    // If critic says proceed and no need for gaps analysis, we're done
    if (CriticAgent.shouldProceed(assessmentReport) && !CriticAgent.hasBlockingConcerns(assessmentReport)) {
      return {
        status: 'success',
        assessmentReport,
      };
    }

    // Run Gap Detector
    const gapDetectorInput: GapDetectorInput = {
      intentSpec,
      assessmentReport,
      contextPack,
    };
    const gapResult = await this.gapDetector.executeWithRetry(gapDetectorInput, runId);
    checkpoints.push(gapResult.checkpoint);

    if (!gapResult.success || !gapResult.output) {
      return {
        status: 'failed',
        assessmentReport,
        failedStage: 'gaps',
        error: gapResult.error,
      };
    }

    const gapReport = gapResult.output;

    // If no blocking gaps and can proceed with defaults, we're done
    if (GapDetectorAgent.canProceed(gapReport)) {
      return {
        status: 'success',
        assessmentReport,
        gapReport,
      };
    }

    // Need user input - run User Prompter
    const prompterInput: UserPrompterInput = {
      gapReport,
      intentSpec,
      contextPack,
    };
    const prompterResult = await this.userPrompter.executeWithRetry(prompterInput, runId);
    checkpoints.push(prompterResult.checkpoint);

    if (!prompterResult.success || !prompterResult.output) {
      return {
        status: 'failed',
        assessmentReport,
        gapReport,
        failedStage: 'prompt',
        error: prompterResult.error,
      };
    }

    const userQuestions = prompterResult.output;

    return {
      status: 'awaiting_input',
      assessmentReport,
      gapReport,
      userQuestions,
    };
  }

  /**
   * Continue pipeline after user provides answers
   */
  async continueWithAnswers(
    runId: string,
    previousResult: PipelineRunResult,
    userResponse: UserResponse
  ): Promise<PipelineRunResult> {
    if (!previousResult.intentSpec) {
      throw new Error('Cannot continue: no intent spec in previous result');
    }

    const contextPack = previousResult.contextPack!;
    const checkpoints = [...previousResult.checkpoints];
    const trace = { ...previousResult.trace, status: 'running' as const };

    // Apply user answers to the intent spec
    const updatedIntentSpec = this.applyAnswersToIntent(
      previousResult.intentSpec,
      userResponse,
      previousResult.gapReport
    );

    // Clear blocking questions if answered
    const hasBlockingQuestions = updatedIntentSpec.open_questions.some((q) => q.blocking);

    if (!hasBlockingQuestions) {
      // Re-run from planning stage
      const plannerResult = await this.planner.executeWithRetry(
        { intentSpec: updatedIntentSpec, contextPack },
        runId
      );
      checkpoints.push(plannerResult.checkpoint);

      if (!plannerResult.success || !plannerResult.output) {
        return this.buildFailedResult(runId, 'plan', checkpoints, trace, plannerResult.error);
      }

      const actionPlan = plannerResult.output;

      // Run verification on the new plan
      const verifierInput: VerifierInput = {
        actionPlan,
        intentSpec: updatedIntentSpec,
        contextPack,
      };
      const verifierResult = await this.verifier.executeWithRetry(verifierInput, runId);
      checkpoints.push(verifierResult.checkpoint);

      if (!verifierResult.success || !verifierResult.output) {
        return this.buildFailedResult(runId, 'verify', checkpoints, trace, verifierResult.error);
      }

      const verificationReport = verifierResult.output;

      // Check if plan requires approval
      if (PlannerAgent.requiresApproval(actionPlan) || VerifierAgent.needsHumanReview(verificationReport)) {
        return this.buildResult(runId, 'awaiting_approval', checkpoints, trace, {
          contextPack,
          interpreterOutput: previousResult.interpreterOutput,
          contractDrafts: previousResult.contractDrafts,
          intentSpec: updatedIntentSpec,
          assessmentReport: previousResult.assessmentReport,
          gapReport: previousResult.gapReport,
          actionPlan,
          verificationReport,
          preview: actionPlan.preview,
          currentStage: 'verify',
        });
      }

      return this.buildResult(runId, 'completed', checkpoints, trace, {
        contextPack,
        interpreterOutput: previousResult.interpreterOutput,
        contractDrafts: previousResult.contractDrafts,
        intentSpec: updatedIntentSpec,
        assessmentReport: previousResult.assessmentReport,
        gapReport: previousResult.gapReport,
        actionPlan,
        verificationReport,
        preview: actionPlan.preview,
        currentStage: 'verify',
      });
    }

    // Still has blocking questions - generate new questions
    const userQuestions = this.buildUserQuestionsFromIntent(updatedIntentSpec);
    return this.buildResult(runId, 'awaiting_input', checkpoints, trace, {
      contextPack,
      interpreterOutput: previousResult.interpreterOutput,
      contractDrafts: previousResult.contractDrafts,
      intentSpec: updatedIntentSpec,
      assessmentReport: previousResult.assessmentReport,
      gapReport: previousResult.gapReport,
      userQuestions,
      currentStage: 'interpret',
    });
  }

  /**
   * Verify a modified plan (used by approve endpoint when editing)
   */
  async verifyPlan(
    runId: string,
    previousResult: PipelineRunResult,
    modifiedPlan: ActionPlan
  ): Promise<PipelineRunResult> {
    if (!previousResult.intentSpec || !previousResult.contextPack) {
      throw new Error('Cannot verify: missing intent spec or context pack');
    }

    const contextPack = previousResult.contextPack;
    const intentSpec = previousResult.intentSpec;
    const checkpoints = [...previousResult.checkpoints];
    const trace = { ...previousResult.trace, status: 'running' as const };

    // Run verification on the modified plan
    const verifierInput: VerifierInput = {
      actionPlan: modifiedPlan,
      intentSpec,
      contextPack,
    };
    const verifierResult = await this.verifier.executeWithRetry(verifierInput, runId);
    checkpoints.push(verifierResult.checkpoint);

    if (!verifierResult.success || !verifierResult.output) {
      return this.buildFailedResult(runId, 'verify', checkpoints, trace, verifierResult.error);
    }

    const verificationReport = verifierResult.output;

    // Check verification result
    if (VerifierAgent.isRejected(verificationReport)) {
      return this.buildResult(runId, 'failed', checkpoints, trace, {
        contextPack,
        interpreterOutput: previousResult.interpreterOutput,
        contractDrafts: previousResult.contractDrafts,
        intentSpec,
        assessmentReport: previousResult.assessmentReport,
        gapReport: previousResult.gapReport,
        actionPlan: modifiedPlan,
        verificationReport,
        preview: modifiedPlan.preview,
        currentStage: 'verify',
        error: {
          stage: 'verify',
          code: 'VERIFICATION_REJECTED',
          message: verificationReport.verdict_reason,
        },
      });
    }

    if (VerifierAgent.needsHumanReview(verificationReport) || PlannerAgent.requiresApproval(modifiedPlan)) {
      return this.buildResult(runId, 'awaiting_approval', checkpoints, trace, {
        contextPack,
        interpreterOutput: previousResult.interpreterOutput,
        contractDrafts: previousResult.contractDrafts,
        intentSpec,
        assessmentReport: previousResult.assessmentReport,
        gapReport: previousResult.gapReport,
        actionPlan: modifiedPlan,
        verificationReport,
        preview: modifiedPlan.preview,
        currentStage: 'verify',
      });
    }

    // Modified plan passes verification
    return this.buildResult(runId, 'completed', checkpoints, trace, {
      contextPack,
      interpreterOutput: previousResult.interpreterOutput,
      contractDrafts: previousResult.contractDrafts,
      intentSpec,
      assessmentReport: previousResult.assessmentReport,
      gapReport: previousResult.gapReport,
      actionPlan: modifiedPlan,
      verificationReport,
      preview: modifiedPlan.preview,
      currentStage: 'verify',
    });
  }

  /**
   * Build user questions from InterpreterOutput (new format)
   */
  private buildUserQuestionsFromInterpreterOutput(
    output: InterpreterOutput,
    intentSpec: IntentSpec
  ): UserQuestions {
    const blockingQuestions = InterpreterAgent.getBlockingQuestions(output);

    return {
      question_set_id: `qs_${uuidv4()}`,
      created_at: new Date().toISOString(),
      intent_id: intentSpec.intent_id,
      questions: blockingQuestions.slice(0, 3).map((q) => ({
        id: q.id,
        text: q.question,
        type: q.suggestedAnswers && q.suggestedAnswers.length > 0 ? 'single_choice' : 'text',
        options: q.suggestedAnswers?.map((a) => ({ value: a, label: a })),
        default_value: q.defaultAnswer,
        required: q.priority === 'blocking',
        related_field: q.slot,
      })),
      can_proceed_without: !blockingQuestions.some((q) => q.priority === 'blocking' && !q.defaultAnswer),
      default_action_if_skipped: 'Use defaults for unanswered questions',
      context_summary: intentSpec.summary || 'Please answer these questions to continue',
      priority: 'normal',
    };
  }

  /**
   * Build user questions from validation results
   */
  private buildUserQuestionsFromValidation(
    validation: MultiDraftValidationResult,
    intentSpec: IntentSpec
  ): UserQuestions {
    const questions = validation.allClarifyingQuestions;

    return {
      question_set_id: `qs_${uuidv4()}`,
      created_at: new Date().toISOString(),
      intent_id: intentSpec.intent_id,
      questions: questions.slice(0, 3).map((q) => ({
        id: q.questionId,
        text: q.question,
        type: q.suggestedAnswers && q.suggestedAnswers.length > 0 ? 'single_choice' : 'text',
        options: q.suggestedAnswers?.map((a) => ({ value: a, label: a })),
        default_value: q.defaultAnswer,
        required: q.priority === 'blocking',
        related_field: q.forSlot,
      })),
      can_proceed_without: false,
      default_action_if_skipped: 'Cannot proceed - required information missing',
      context_summary: validation.summary || 'Please provide the missing information',
      priority: 'high',
    };
  }

  /**
   * Build user questions from intent spec (legacy - for interpreter-originated questions)
   */
  private buildUserQuestionsFromIntent(intentSpec: IntentSpec): UserQuestions {
    const blockingQuestions = intentSpec.open_questions.filter((q) => q.blocking);

    return {
      question_set_id: `qs_${uuidv4()}`,
      created_at: new Date().toISOString(),
      intent_id: intentSpec.intent_id,
      questions: blockingQuestions.slice(0, 3).map((q) => ({
        id: q.question_id,
        text: q.question,
        type: q.suggested_answers && q.suggested_answers.length > 0 ? 'single_choice' : 'text',
        options: q.suggested_answers?.map((a) => ({ value: a, label: a })),
        default_value: q.default_answer,
        required: q.blocking,
        related_field: q.related_field,
      })),
      can_proceed_without: !blockingQuestions.some((q) => q.blocking && !q.default_answer),
      default_action_if_skipped: 'Use defaults for unanswered questions',
      context_summary: intentSpec.summary || 'Please answer these questions to continue',
      priority: 'normal',
    };
  }

  /**
   * Apply user answers to intent spec
   */
  private applyAnswersToIntent(
    intentSpec: IntentSpec,
    userResponse: UserResponse,
    gapReport?: GapReport
  ): IntentSpec {
    const answerMap = new Map(
      userResponse.answers.map((a) => [a.question_id, a.value])
    );

    // Mark answered questions as resolved
    const updatedQuestions = intentSpec.open_questions.map((q) => {
      if (answerMap.has(q.question_id) && !userResponse.answers.find(a => a.question_id === q.question_id)?.skipped) {
        return { ...q, blocking: false };
      }
      return q;
    });

    // Apply defaults from gap report for skipped questions
    if (gapReport && userResponse.proceeded_with_defaults) {
      gapReport.suggested_defaults.forEach((def) => {
        // Find if there's an unanswered question related to this field
        const relatedQuestion = intentSpec.open_questions.find(
          (q) => q.related_field === def.field && !answerMap.has(q.question_id)
        );
        if (relatedQuestion) {
          // Mark as answered with default
          const idx = updatedQuestions.findIndex((q) => q.question_id === relatedQuestion.question_id);
          if (idx >= 0) {
            updatedQuestions[idx] = { ...updatedQuestions[idx], blocking: false };
          }
        }
      });
    }

    // If all blocking questions are answered, update recommended next step
    const hasBlockingQuestions = updatedQuestions.some((q) => q.blocking);

    return {
      ...intentSpec,
      open_questions: updatedQuestions,
      recommended_next_step: hasBlockingQuestions ? 'ask_user' : 'draft_plan',
    };
  }

  /**
   * Build a successful result
   */
  private buildResult(
    runId: string,
    status: PipelineStatus,
    checkpoints: Checkpoint[],
    trace: ExecutionTrace,
    data: Partial<PipelineRunResult>
  ): PipelineRunResult {
    const totalDuration = checkpoints.reduce((sum, c) => sum + c.duration_ms, 0);
    const totalTokens = checkpoints.reduce((sum, c) => sum + (c.token_count || 0), 0);

    trace.status = status;
    trace.checkpoints = checkpoints;
    trace.total_duration_ms = totalDuration;
    trace.total_tokens = totalTokens;
    trace.current_stage = data.currentStage;

    if (status === 'completed') {
      trace.completed_at = new Date().toISOString();
      trace.final_intent_spec = data.intentSpec;
      trace.final_action_plan = data.actionPlan;
      trace.final_state_diff = data.actionPlan?.expected_state_diff;
    }

    return {
      runId,
      status,
      checkpoints,
      trace,
      ...data,
    };
  }

  /**
   * Build a failed result
   */
  private buildFailedResult(
    runId: string,
    stage: PipelineStage,
    checkpoints: Checkpoint[],
    trace: ExecutionTrace,
    errorMessage?: string
  ): PipelineRunResult {
    const error = {
      stage,
      code: 'PIPELINE_ERROR',
      message: errorMessage || 'Unknown error',
    };

    trace.status = 'failed';
    trace.checkpoints = checkpoints;
    trace.error = error;

    return {
      runId,
      status: 'failed',
      currentStage: stage,
      checkpoints,
      trace,
      error,
    };
  }
}

// Export a singleton instance for convenience
let orchestratorInstance: PipelineOrchestrator | null = null;

export function getPipelineOrchestrator(config?: Partial<PipelineConfig>): PipelineOrchestrator {
  if (!orchestratorInstance || config) {
    orchestratorInstance = new PipelineOrchestrator(config);
  }
  return orchestratorInstance;
}

export function resetPipelineOrchestrator(): void {
  orchestratorInstance = null;
}
