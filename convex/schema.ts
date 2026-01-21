import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  // Folders for organizing tests
  folders: defineTable({
    name: v.string(),
    parentId: v.optional(v.id('folders')),
    order: v.number(),
    createdAt: v.string(),
  })
    .index('by_parent', ['parentId'])
    .index('by_parent_order', ['parentId', 'order']),

  // Test runs - each invocation of the pipeline
  testRuns: defineTable({
    testNumber: v.optional(v.number()), // Auto-increment test ID for display
    inputText: v.string(),
    domain: v.optional(v.string()),
    folderId: v.optional(v.id('folders')), // Folder for organization
    context: v.optional(v.any()),
    status: v.string(), // 'running' | 'awaiting_input' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled'
    currentStage: v.optional(v.string()),
    config: v.optional(v.any()), // PipelineConfig
    // All stage outputs for compiled summary
    stageOutputs: v.optional(v.object({
      contextPack: v.optional(v.any()),
      interpreterOutput: v.optional(v.any()), // ContractDraft-based output
      contractDrafts: v.optional(v.any()), // Array of ContractDraft
      // Resolver stage output
      resolverOutput: v.optional(v.object({
        resolved_refs: v.array(v.object({
          draft_index: v.number(),
          slot_name: v.string(),
          original_ref: v.any(),
          status: v.string(), // 'resolved' | 'ambiguous' | 'missing' | 'unchanged'
          resolved_id: v.optional(v.string()),
          resolved_entity: v.optional(v.any()),
          candidates: v.optional(v.array(v.object({
            id: v.string(),
            name: v.string(),
            score: v.number(),
            why: v.string(),
          }))),
          tool_calls_made: v.array(v.object({
            tool_name: v.string(),
            args: v.any(),
            result_count: v.optional(v.number()),
            duration_ms: v.optional(v.number()),
          })),
          confidence: v.number(),
          blocking_question: v.optional(v.object({
            question_id: v.string(),
            question: v.string(),
            candidates: v.array(v.any()),
          })),
          rule_used: v.optional(v.string()),
          ranking_trace: v.optional(v.array(v.object({
            candidate_id: v.string(),
            scores: v.any(),
            total_score: v.number(),
          }))),
        })),
        updated_drafts: v.optional(v.any()), // ContractDraft[] with resolved refs
        rules_matched: v.array(v.string()),
        total_tool_calls: v.number(),
        total_duration_ms: v.number(),
        all_resolved: v.boolean(),
        blocking_questions: v.array(v.any()),
      })),
      intentSpec: v.optional(v.any()), // Legacy: kept for compatibility
      assessmentReport: v.optional(v.any()),
      gapReport: v.optional(v.any()),
      userQuestions: v.optional(v.any()),
      actionPlan: v.optional(v.any()),
      verificationReport: v.optional(v.any()),
      // Tool injection provenance
      toolset_id_used: v.optional(v.string()), // Which toolset was injected into Planner
      tool_names_used: v.optional(v.array(v.string())), // Tool names in the toolset
      tool_token_estimate: v.optional(v.number()), // Approx tokens for tool injection
      toolset_name: v.optional(v.string()), // Human-readable toolset name
      // STEP 2: ExpectedStateDiff and Compiler outputs
      expectedStateDiff: v.optional(v.any()), // ExpectedStateDiffV1
      compilerOutput: v.optional(v.any()), // CompilerOutput
      compilerDiagnostics: v.optional(v.array(v.any())), // CompileDiagnostic[]
      diffCoverage: v.optional(v.any()), // DiffCoverageResult
      // Tool validation results
      toolValidation: v.optional(v.any()), // PlanToolValidationResult
      toolExampleValidation: v.optional(v.any()), // ToolExampleValidationResult[]
    })),
    // NEW: Knowledge injection tracking
    injectedContextRefs: v.optional(v.object({
      prompts: v.array(v.object({
        agentName: v.string(),
        version: v.number(),
      })),
      contracts: v.array(v.object({
        contractType: v.string(),
        version: v.optional(v.string()),
      })),
      docs: v.array(v.object({
        documentId: v.string(),
        title: v.string(),
      })),
    })),
    // STEP 3B: Contract Provenance Tracking
    contractProvenance: v.optional(v.object({
      // Contract types injected (from v1 registry)
      contractTypesInjected: v.array(v.string()),
      // Versions of each contract
      contractVersionsInjected: v.any(), // Record<string, string>
      // Concept pack version used
      conceptsPackVersion: v.string(),
      // Operation contracts injected (from v2 registry)
      operationContractsInjected: v.optional(v.array(v.string())),
      // Concept packs included
      conceptPacksIncluded: v.optional(v.array(v.string())),
      // Timestamp of injection
      injectedAt: v.string(),
    })),
    // STEP 3B: Contract Coverage Report
    contractCoverageReport: v.optional(v.object({
      routedContractTypes: v.array(v.string()),
      injectedOperationContracts: v.array(v.string()),
      missingRequiredSlots: v.array(v.object({
        slot: v.string(),
        operationContract: v.string(),
        severity: v.string(), // 'blocking' | 'warning'
      })),
      blockingQuestionsProduced: v.array(v.object({
        questionId: v.string(),
        question: v.string(),
        forSlot: v.string(),
        fromContract: v.string(),
      })),
      conceptClassification: v.optional(v.object({
        chosenConcept: v.string(),
        rationale: v.string(),
        confidence: v.number(),
        ambiguityNotes: v.optional(v.string()),
      })),
      coverageScore: v.number(),
      summary: v.string(),
    })),
    // STEP 3C: InjectionPlan - single source of truth for all injections
    injectionPlan: v.optional(v.object({
      version: v.string(), // 'v1'
      runId: v.string(),
      createdAt: v.string(),
      // Routing info
      routingInfo: v.object({
        domain: v.string(),
        routerCandidates: v.array(v.object({
          contractKey: v.string(),
          score: v.number(),
          reasons: v.array(v.string()),
        })),
        confidence: v.number(),
        reasons: v.array(v.string()),
        llmFallbackUsed: v.optional(v.boolean()),
        ambiguous: v.optional(v.boolean()),
      }),
      // Selected operation contracts
      selectedContracts: v.array(v.object({
        contractId: v.string(),
        contractKey: v.string(),
        version: v.string(),
        reason: v.string(),
        evidence: v.optional(v.string()),
      })),
      // Included packs
      includedPacks: v.object({
        groovyConceptsCore: v.object({
          packId: v.string(),
          version: v.string(),
          included: v.boolean(),
          tokenEstimate: v.optional(v.number()),
        }),
        extendedConceptPacks: v.array(v.object({
          packId: v.string(),
          version: v.string(),
          included: v.boolean(),
          tokenEstimate: v.optional(v.number()),
        })),
        toolSemanticsPack: v.object({
          packId: v.string(),
          version: v.string(),
          included: v.boolean(),
          tokenEstimate: v.optional(v.number()),
        }),
        domainPack: v.optional(v.object({
          domain: v.string(),
          version: v.string(),
          included: v.boolean(),
          tokenEstimate: v.optional(v.number()),
        })),
        toolsetBundle: v.optional(v.object({
          toolsetId: v.string(),
          toolsetName: v.string(),
          toolNames: v.array(v.string()),
          toolVersions: v.any(),
          tokenEstimate: v.number(),
        })),
      }),
      // Assembly stats
      assemblyStats: v.object({
        tokenEstimateTotal: v.number(),
        perSectionEstimates: v.object({
          groovyConceptsCore: v.number(),
          extendedConceptPacks: v.number(),
          toolSemanticsPack: v.number(),
          domainPack: v.number(),
          operationContracts: v.number(),
          toolsetBundle: v.number(),
          systemRules: v.number(),
        }),
        assemblyDurationMs: v.number(),
      }),
      // Context blocks for agents
      contextBlocks: v.object({
        interpreterContextText: v.string(),
        plannerContextText: v.string(),
        interpreterTokenEstimate: v.number(),
        plannerTokenEstimate: v.number(),
      }),
      // Debug trace
      debug: v.object({
        selectionTrace: v.array(v.object({
          item: v.string(),
          category: v.string(),
          reason: v.string(),
          evidence: v.optional(v.string()),
          order: v.number(),
        })),
      }),
    })),
    // NEW: Stage-level flagging for eval with reason codes (STEP 3A enhanced)
    stageFlags: v.optional(v.object({
      context: v.optional(v.object({
        flag: v.string(), // 'good' | 'bad' | 'neutral' | 'warn' (legacy compat)
        annotation: v.optional(v.string()), // legacy compat
        // STEP 3A: Enhanced fields
        status: v.optional(v.string()), // 'good' | 'bad' | 'neutral' | 'warn'
        reasons: v.optional(v.array(v.string())), // ReasonCode[]
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      route: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      interpret: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      resolve: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      assess: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      gaps: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      plan: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
      verify: v.optional(v.object({
        flag: v.string(),
        annotation: v.optional(v.string()),
        status: v.optional(v.string()),
        reasons: v.optional(v.array(v.string())),
        notes: v.optional(v.string()),
        flaggedAt: v.optional(v.string()),
        flaggedBy: v.optional(v.string()),
      })),
    })),
    // NEW: Approval status for dataset curation
    approvalStatus: v.optional(v.string()), // 'pending' | 'approved_for_dataset' | 'rejected' | 'needs_review'
    approvalNote: v.optional(v.string()),
    approvedAt: v.optional(v.string()),
    approvedBy: v.optional(v.string()),
    // Final outputs
    finalIntentSpec: v.optional(v.any()),
    finalActionPlan: v.optional(v.any()),
    finalStateDiff: v.optional(v.any()),
    // Timing
    startedAt: v.string(),
    completedAt: v.optional(v.string()),
    totalDurationMs: v.optional(v.number()),
    totalTokens: v.optional(v.number()),
    // Error info
    error: v.optional(v.any()),
    // LLM Judge evaluation
    evaluation: v.optional(v.object({
      overallScore: v.number(),
      stageScores: v.any(), // { [stage]: { accuracy, completeness, relevance } }
      feedback: v.string(),
      suggestions: v.array(v.string()),
      evaluatedAt: v.string(),
      judgeModel: v.string(),
    })),
    // If this test was generated by the judge
    generatedScenario: v.optional(v.object({
      expectedBehavior: v.string(),
      testCategory: v.string(),
      difficulty: v.string(),
      // Oracle test case with expected outputs for objective comparison
      oracleTestCase: v.optional(v.any()),
    })),
    // Oracle comparison results (when oracle test was run and compared)
    oracleComparison: v.optional(v.object({
      overallMatch: v.number(),
      domainMatch: v.boolean(),
      contractTypeMatch: v.boolean(),
      intentScore: v.number(),
      slotComparison: v.any(),
      toolComparison: v.any(),
      questionComparison: v.any(),
      assertionResults: v.array(v.any()),
      summary: v.string(),
      criticalFailures: v.array(v.string()),
      suggestions: v.array(v.string()),
      comparedAt: v.string(),
    })),
    // Pipeline metadata for non-blocking runs
    pipelineMetadata: v.optional(v.object({
      completedWithGaps: v.boolean(),
      gapsEncountered: v.number(),
      requiredGapsCount: v.number(),
      questionsGenerated: v.optional(v.any()),
      assumptionsMade: v.array(v.string()),
      wouldHaveBlocked: v.boolean(),
    })),
    // Per-stage confidence tracking
    stageConfidence: v.optional(v.object({
      context: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      interpret: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      resolve: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      assess: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      gaps: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      plan: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
      verify: v.optional(v.object({
        score: v.number(),
        reasoning: v.string(),
        flaggedItems: v.array(v.string()),
      })),
    })),
    // Context gap analysis
    contextAnalysis: v.optional(v.object({
      missingContext: v.array(v.object({
        field: v.string(),
        reason: v.string(),
        impact: v.string(),
      })),
      assumptionsMade: v.array(v.object({
        assumption: v.string(),
        confidence: v.number(),
        verificationNeeded: v.boolean(),
      })),
      questionsNotAsked: v.array(v.object({
        question: v.string(),
        wouldImprove: v.string(),
      })),
    })),
  })
    .index('by_status', ['status'])
    .index('by_domain', ['domain'])
    .index('by_test_number', ['testNumber'])
    .index('by_folder', ['folderId'])
    .index('by_approval_status', ['approvalStatus']),

  // Dataset entries - curated examples for adapter training
  datasetEntries: defineTable({
    // Source
    sourceRunId: v.id('testRuns'),
    sourceTestNumber: v.optional(v.number()),
    // Input
    inputText: v.string(),
    domain: v.string(),
    context: v.optional(v.any()), // Original context from test run

    // ===== Observed/Gold/Diff System (STEP 3A: Section-based) =====
    // Observed data (from pipeline run) - section-based structure
    observed: v.optional(v.object({
      // Core sections
      contractDrafts: v.any(), // Array of ContractDraft with slotValues, assumptions, openQuestions
      clarifyingQuestions: v.optional(v.array(v.any())), // Flattened questions from all drafts
      actionPlan: v.optional(v.any()), // ActionPlan with tool_calls
      expectedDiff: v.optional(v.any()), // Expected entity changes (legacy)
      // STEP 2: ExpectedStateDiff and Compiler
      expectedStateDiff: v.optional(v.any()), // ExpectedStateDiffV1
      compilerOutput: v.optional(v.any()), // CompilerOutput
      // STEP 3A: Additional sections for granular tracking
      slots: v.optional(v.any()), // Extracted slot values (per ContractDraft)
      questions: v.optional(v.array(v.any())), // Explicit questions section
      toolCalls: v.optional(v.array(v.any())), // Extracted tool calls from actionPlan
      assumptions: v.optional(v.array(v.any())), // Extracted assumptions
      routing: v.optional(v.any()), // Routing decision
      // Metadata
      meta: v.optional(v.object({
        capturedAt: v.optional(v.string()),
        modelVersions: v.optional(v.any()),
        // STEP 3B: Contract provenance in observed data
        contractProvenance: v.optional(v.object({
          contractTypesInjected: v.optional(v.array(v.string())),
          contractVersionsInjected: v.optional(v.any()),
          conceptsPackVersion: v.optional(v.string()),
          operationContractsInjected: v.optional(v.array(v.string())),
          conceptPacksIncluded: v.optional(v.array(v.string())),
        })),
        // STEP 3B: Concept classification
        conceptClassification: v.optional(v.object({
          chosenConcept: v.optional(v.string()),
          rationale: v.optional(v.string()),
          confidence: v.optional(v.number()),
        })),
        // STEP 3C: InjectionPlan snapshot
        injectionPlanSnapshot: v.optional(v.any()),
      })),
    })),
    // Gold data (manually curated reference) - section-based structure
    gold: v.optional(v.object({
      // Core sections (same as observed) - all optional for section-based promotion
      contractDrafts: v.optional(v.any()), // Curated ContractDraft array
      clarifyingQuestions: v.optional(v.array(v.any())),
      actionPlan: v.optional(v.any()),
      expectedDiff: v.optional(v.any()),
      // STEP 2: ExpectedStateDiff and Compiler
      expectedStateDiff: v.optional(v.any()), // ExpectedStateDiffV1
      compilerOutput: v.optional(v.any()), // CompilerOutput
      // STEP 3A: Section-based gold
      slots: v.optional(v.any()), // Curated slot values
      questions: v.optional(v.array(v.any())), // Curated questions
      toolCalls: v.optional(v.array(v.any())), // Curated tool calls
      assumptions: v.optional(v.array(v.any())), // Curated assumptions
      routing: v.optional(v.any()), // Curated routing
      // STEP 3A: Gold metadata
      meta: v.optional(v.object({
        curatedAt: v.optional(v.string()),
        curatedBy: v.optional(v.string()),
        sectionsPresent: v.optional(v.array(v.string())), // Which sections have gold data
        // STEP 3C: InjectionPlan snapshot for reproducibility
        injectionPlanSnapshot: v.optional(v.any()),
      })),
    })),
    // Computed semantic diff between observed and gold
    diff: v.optional(v.object({
      diffId: v.string(),
      computedAt: v.string(),
      slotDiffs: v.array(v.any()), // SlotDiff[]
      questionDiffs: v.array(v.any()), // QuestionDiff[]
      planStepDiffs: v.array(v.any()), // PlanStepDiff[]
      assumptionDiffs: v.optional(v.array(v.any())), // AssumptionDiff[]
      // Legacy scores
      slotMatchScore: v.number(), // 0-1
      questionMatchScore: v.number(), // 0-1
      planMatchScore: v.number(), // 0-1
      overallScore: v.number(), // 0-1 weighted average
      summary: v.string(), // Human-readable summary
      // STEP 3A: Per-section scores
      slotsScore: v.optional(v.number()),
      questionsScore: v.optional(v.number()),
      expectedStateDiffScore: v.optional(v.number()),
      compilerScore: v.optional(v.number()),
      toolCallsScore: v.optional(v.number()),
      assumptionsScore: v.optional(v.number()),
      routingScore: v.optional(v.number()),
      // STEP 3A: Worst section indicator
      worstSection: v.optional(v.string()),
      worstSectionScore: v.optional(v.number()),
    })),
    // STEP 3A: Diff status tracking
    diffStatus: v.optional(v.string()), // 'missing' | 'stale' | 'fresh'
    diffUpdatedAt: v.optional(v.string()),
    needsDiff: v.optional(v.boolean()),
    // STEP 3A: Gold completeness tracking
    goldCompleteness: v.optional(v.object({
      sectionsPresent: v.array(v.string()),
      totalSections: v.number(),
      completionPercent: v.number(),
    })),
    // STEP 3A: Provenance (from source test run)
    provenance: v.optional(v.object({
      runId: v.optional(v.id('testRuns')),
      modelVersions: v.optional(v.any()),
      toolsetIdUsed: v.optional(v.string()),
      tokenCounts: v.optional(v.object({
        total: v.optional(v.number()),
        interpreter: v.optional(v.number()),
        planner: v.optional(v.number()),
      })),
      timestamps: v.optional(v.object({
        runStartedAt: v.optional(v.string()),
        runCompletedAt: v.optional(v.string()),
        entryCreatedAt: v.optional(v.string()),
      })),
      stageFlags: v.optional(v.any()), // Copied from testRuns.stageFlags
    })),
    // STEP 3A: Dataset-level labels (separate from stage flags)
    datasetLabels: v.optional(v.object({
      reasonCodes: v.array(v.string()),
      tags: v.array(v.string()),
      notes: v.optional(v.string()),
      labeledAt: v.optional(v.string()),
      labeledBy: v.optional(v.string()),
    })),

    // Legacy: Expected output (kept for backward compatibility)
    expectedOutput: v.optional(v.object({
      contractDrafts: v.any(), // Array of ContractDraft
      routingEcho: v.optional(v.any()),
      meta: v.optional(v.any()),
    })),

    // Tool provenance
    toolset_id: v.optional(v.string()), // Which toolset was used for this entry

    // Classification
    contractType: v.string(), // Primary contract type
    tags: v.array(v.string()), // e.g., ['task', 'fashion', 'complex']
    difficulty: v.optional(v.string()), // 'easy' | 'medium' | 'hard'
    category: v.optional(v.string()), // e.g., 'task_creation', 'workflow_setup'
    // Curation status
    status: v.string(), // 'draft' | 'curated' | 'deprecated'
    curatedBy: v.optional(v.string()),
    curatedAt: v.optional(v.string()),
    // Notes
    notes: v.optional(v.string()),
    editedOutput: v.optional(v.any()), // If the output was manually edited
    // Quality metrics (from LLM judge or manual)
    qualityScore: v.optional(v.number()), // 0-1
    qualityNotes: v.optional(v.string()),
    // Metadata
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_source_run', ['sourceRunId'])
    .index('by_status', ['status'])
    .index('by_domain', ['domain'])
    .index('by_contract_type', ['contractType'])
    .index('by_domain_status', ['domain', 'status'])
    .index('by_diff_score', ['diff.overallScore'])
    .index('by_toolset', ['toolset_id']),

  // Checkpoints - records of each stage's output
  checkpoints: defineTable({
    runId: v.id('testRuns'),
    stage: v.string(), // PipelineStage
    inputContract: v.string(),
    outputContract: v.string(),
    output: v.any(),
    validation: v.any(), // ValidationResult
    decision: v.string(), // CheckpointDecision
    decisionReason: v.optional(v.string()),
    loopBackTo: v.optional(v.string()),
    loopBackFeedback: v.optional(v.string()),
    durationMs: v.number(),
    modelId: v.optional(v.string()),
    tokenCount: v.optional(v.number()),
    error: v.optional(v.any()),
    createdAt: v.string(),
  })
    .index('by_run', ['runId'])
    .index('by_run_and_stage', ['runId', 'stage']),

  // Model outputs - for A/B comparison
  modelOutputs: defineTable({
    runId: v.id('testRuns'),
    modelId: v.string(),
    stage: v.string(),
    output: v.any(),
    latencyMs: v.number(),
    tokenCount: v.number(),
    success: v.boolean(),
    errorMessage: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index('by_run', ['runId'])
    .index('by_model', ['modelId'])
    .index('by_run_and_model', ['runId', 'modelId']),

  // Quality ratings - manual evaluation
  qualityRatings: defineTable({
    outputId: v.id('modelOutputs'),
    rating: v.number(), // 1-5
    notes: v.optional(v.string()),
    dimensions: v.optional(v.object({
      accuracy: v.number(),
      completeness: v.number(),
      relevance: v.number(),
      clarity: v.number(),
    })),
    createdAt: v.string(),
  })
    .index('by_output', ['outputId']),

  // User questions pending
  pendingQuestions: defineTable({
    runId: v.id('testRuns'),
    questionSetId: v.string(),
    intentId: v.string(),
    questions: v.any(), // Question[]
    canProceedWithout: v.boolean(),
    defaultActionIfSkipped: v.string(),
    contextSummary: v.string(),
    status: v.string(), // 'pending' | 'answered' | 'skipped'
    answers: v.optional(v.any()), // UserAnswer[]
    createdAt: v.string(),
    answeredAt: v.optional(v.string()),
  })
    .index('by_run', ['runId'])
    .index('by_status', ['status']),

  // Approval requests
  approvalRequests: defineTable({
    runId: v.id('testRuns'),
    planId: v.string(),
    preview: v.any(), // PlanPreview
    riskFlags: v.any(), // RiskFlag[]
    status: v.string(), // 'pending' | 'approved' | 'rejected' | 'edited'
    approvedBy: v.optional(v.string()),
    rejectionReason: v.optional(v.string()),
    edits: v.optional(v.any()),
    createdAt: v.string(),
    resolvedAt: v.optional(v.string()),
  })
    .index('by_run', ['runId'])
    .index('by_status', ['status']),

  // Agent prompt versions - for model versioning (Part 4)
  agentPrompts: defineTable({
    agentName: v.string(),            // 'context-drafter', 'interpreter', etc.
    version: v.number(),              // 1, 2, 3...
    versionLabel: v.string(),         // 'v1', 'v2-beta', etc.
    isActive: v.boolean(),            // Is this the currently active version?
    systemPrompt: v.string(),         // The actual prompt content
    createdAt: v.string(),
    createdBy: v.optional(v.string()),
    description: v.optional(v.string()),  // What changed in this version
    parentVersion: v.optional(v.number()), // Previous version this was based on
    changeSummary: v.optional(v.string()), // Summary of changes from parent
    // Performance tracking
    stats: v.optional(v.object({
      runsCount: v.number(),
      avgScore: v.number(),
      lastUsed: v.string(),
    })),
  })
    .index('by_agent', ['agentName'])
    .index('by_agent_version', ['agentName', 'version'])
    .index('by_agent_active', ['agentName', 'isActive']),

  // Entity Contracts - JSON schemas for business entities (Task, Workflow, Project, etc.)
  entityContracts: defineTable({
    entityType: v.string(),           // 'task', 'workflow', 'project', etc.
    version: v.number(),              // Schema version
    versionLabel: v.string(),         // 'v1', 'v2-beta'
    isActive: v.boolean(),            // Currently active schema
    // The actual JSON Schema
    schema: v.object({
      type: v.literal('object'),
      properties: v.any(),            // JSON Schema properties
      required: v.array(v.string()),  // Required fields
      definitions: v.optional(v.any()), // Shared definitions
    }),
    // For prompt injection
    compactDescription: v.string(),   // ~200 token summary for agents
    fieldDescriptions: v.any(),       // { fieldName: description } for gaps
    inferenceHints: v.optional(v.any()), // How to infer fields from context
    // Metadata
    createdAt: v.string(),
    createdBy: v.optional(v.string()),
    description: v.optional(v.string()),
    parentVersion: v.optional(v.number()),
    // Token tracking
    tokenCount: v.optional(v.number()),
  })
    .index('by_entity_type', ['entityType'])
    .index('by_entity_active', ['entityType', 'isActive'])
    .index('by_entity_version', ['entityType', 'version']),

  // ===== Tool Registry =====
  // Tools - Individual tool definitions for the Planner
  tools: defineTable({
    tool_name: v.string(),            // Unique identifier, e.g. "groovy.task.create"
    title: v.string(),                // Human-readable title, e.g. "Create Task"
    description: v.string(),          // What the tool does
    args_schema_json: v.any(),        // JSON Schema for arguments
    returns_schema_json: v.any(),     // JSON Schema for return value
    side_effects: v.string(),         // "none" | "write_canonical" | "write_external"
    risk_level: v.string(),           // "low" | "medium" | "high"
    required_permissions: v.array(v.string()), // Permissions needed to use this tool
    tags: v.array(v.string()),        // Categorization tags
    examples: v.array(v.object({      // Usage examples
      args: v.any(),
      returns: v.any(),
      description: v.optional(v.string()),
    })),
    version: v.string(),              // Tool version, default "v1"
    is_active: v.boolean(),           // Whether tool is available for use
    // Metadata
    created_at: v.string(),
    updated_at: v.string(),
    created_by: v.optional(v.string()),
    notes: v.optional(v.string()),    // Additional notes about the tool
  })
    .index('by_tool_name', ['tool_name'])
    .index('by_active', ['is_active'])
    .index('by_side_effects', ['side_effects'])
    .index('by_risk_level', ['risk_level']),

  // Toolsets - Collections of tools for different contexts
  toolsets: defineTable({
    toolset_id: v.string(),           // Stable ID like "toolset_groovy_v0"
    name: v.string(),                 // Human label like "Groovy Core V0"
    description: v.optional(v.string()), // What this toolset is for
    tool_names: v.array(v.string()),  // Tool names included in this set
    is_default: v.boolean(),          // Is this the default toolset?
    domain: v.optional(v.string()),   // Domain scope (null = all domains)
    // Metadata
    created_at: v.string(),
    updated_at: v.string(),
    created_by: v.optional(v.string()),
  })
    .index('by_toolset_id', ['toolset_id'])
    .index('by_default', ['is_default'])
    .index('by_domain', ['domain'])
    .index('by_domain_default', ['domain', 'is_default']),

  // ===== Resolver Registry =====
  // ResolverRules - Editable rules for resolving entity references
  resolverRules: defineTable({
    rule_id: v.string(),              // Unique stable ID like "rule_workflow_always_use"
    name: v.string(),                 // Human-readable name
    description: v.optional(v.string()), // What this rule resolves
    is_active: v.boolean(),           // Is this rule currently active?
    // What this rule applies to
    applies_to_concepts: v.array(v.string()), // ['task', 'workflow', 'playbook', 'item', ...]
    applies_to_slots: v.array(v.string()),    // ['workflow_ref', 'playbook_ref', ...]
    // Patterns that trigger this rule
    patterns: v.array(v.object({
      type: v.string(),               // 'phrase' | 'regex' | 'keyword'
      value: v.string(),              // The pattern to match
      weight: v.number(),             // How strongly this pattern indicates this rule
      examples: v.optional(v.array(v.string())), // Example phrases that match
    })),
    // Required semantic slots this rule needs to resolve
    required_slots: v.array(v.string()), // ['workflow_ref', 'stage_ref', etc.]
    // Retrieval plan - which lookup tools to call and how
    retrieval_plan: v.array(v.object({
      tool_name: v.string(),          // e.g., 'groovy.workflow.get_most_used'
      args_template: v.any(),         // Template with {{placeholders}} for args
      max_results: v.number(),        // Limit results from this tool
      purpose: v.string(),            // Why this tool is called
      order: v.number(),              // Order to execute (can be parallel if same order)
      condition: v.optional(v.string()), // Optional: only run if condition met
    })),
    // Ranking configuration
    ranking: v.object({
      method: v.string(),             // 'heuristic' | 'llm' | 'hybrid'
      weights: v.object({
        recency: v.number(),          // Weight for recent usage
        usage: v.number(),            // Weight for usage frequency
        tagMatch: v.number(),         // Weight for matching tags
        nameMatch: v.number(),        // Weight for name similarity
        contextMatch: v.number(),     // Weight for context relevance
      }),
      llm_prompt_template: v.optional(v.string()), // If method=llm or hybrid
    }),
    // Disambiguation configuration
    disambiguation: v.object({
      ask_if_ambiguous: v.boolean(),  // Should we ask if multiple candidates?
      max_candidates: v.number(),     // Max candidates to show in question
      question_template: v.string(),  // Template for disambiguation question
      include_previews: v.boolean(),  // Show candidate details in question
    }),
    // Confidence thresholds
    thresholds: v.object({
      auto_resolve_min_confidence: v.number(), // >= this = auto-resolve (0.85)
      ask_min_confidence: v.number(),          // >= this = ask, else fail (0.55)
      min_pattern_score: v.optional(v.number()), // Min score for pattern to match rule
    }),
    // Examples for testing and training
    examples: v.array(v.object({
      input_text: v.string(),         // Example user input
      context: v.optional(v.any()),   // Example context
      expected_tool_calls: v.optional(v.array(v.object({
        tool_name: v.string(),
        args: v.any(),
      }))),
      expected_resolution: v.optional(v.object({
        resolved_id: v.optional(v.string()),
        candidates: v.optional(v.array(v.any())),
        status: v.string(),           // 'resolved' | 'ambiguous' | 'missing'
      })),
      notes: v.optional(v.string()),
    })),
    // Metadata
    version: v.number(),              // Rule version for tracking changes
    domain: v.optional(v.string()),   // Domain scope (null = all)
    priority: v.number(),             // Higher = checked first when multiple rules match
    created_at: v.string(),
    updated_at: v.string(),
    created_by: v.optional(v.string()),
  })
    .index('by_rule_id', ['rule_id'])
    .index('by_active', ['is_active'])
    .index('by_domain', ['domain'])
    .index('by_domain_active', ['domain', 'is_active'])
    .index('by_priority', ['priority']),

  // ResolverFixtures - Mock data for resolver testing
  resolverFixtures: defineTable({
    fixture_id: v.string(),           // Unique stable ID
    name: v.string(),                 // Human-readable name
    description: v.optional(v.string()),
    domain: v.optional(v.string()),   // Domain scope
    // Mock data for different entity types
    workflows: v.optional(v.array(v.object({
      id: v.string(),
      name: v.string(),
      description: v.optional(v.string()),
      tags: v.array(v.string()),
      domain: v.optional(v.string()),
      stages: v.optional(v.array(v.object({
        stage_id: v.string(),
        name: v.string(),
        order: v.number(),
      }))),
      usage_count: v.optional(v.number()),
      usage_score: v.optional(v.number()),
      last_used_at: v.optional(v.string()),
      updated_at: v.optional(v.string()),
    }))),
    playbooks: v.optional(v.array(v.object({
      id: v.string(),
      name: v.string(),
      description: v.optional(v.string()),
      tags: v.array(v.string()),
      domain: v.optional(v.string()),
      trigger_type: v.optional(v.string()),
      run_count: v.optional(v.number()),
      usage_score: v.optional(v.number()),
      last_used_at: v.optional(v.string()),
    }))),
    tasks: v.optional(v.array(v.object({
      id: v.string(),
      name: v.string(),
      description: v.optional(v.string()),
      status: v.optional(v.string()),
      assignee: v.optional(v.object({
        id: v.string(),
        name: v.string(),
      })),
      workflow_id: v.optional(v.string()),
      due_date: v.optional(v.string()),
      priority: v.optional(v.string()),
    }))),
    users: v.optional(v.array(v.object({
      id: v.string(),
      name: v.string(),
      email: v.optional(v.string()),
      role: v.optional(v.string()),
      team_id: v.optional(v.string()),
    }))),
    teams: v.optional(v.array(v.object({
      id: v.string(),
      name: v.string(),
      domain: v.optional(v.string()),
      member_count: v.optional(v.number()),
    }))),
    items: v.optional(v.array(v.object({
      id: v.string(),
      code: v.string(),
      code_type: v.string(),
      name: v.string(),
      type: v.string(),
      status: v.optional(v.string()),
      location: v.optional(v.object({
        id: v.string(),
        name: v.string(),
      })),
    }))),
    // Usage statistics for ranking
    usage_stats: v.optional(v.object({
      workflow_usage: v.optional(v.any()), // { workflow_id: count }
      playbook_usage: v.optional(v.any()), // { playbook_id: count }
      last_accessed: v.optional(v.any()),  // { entity_id: timestamp }
    })),
    // Aliases for fuzzy matching
    aliases: v.optional(v.object({
      workflows: v.optional(v.any()),  // { alias: workflow_id }
      playbooks: v.optional(v.any()),  // { alias: playbook_id }
      users: v.optional(v.any()),      // { nickname: user_id }
    })),
    // Metadata
    is_active: v.boolean(),
    created_at: v.string(),
    updated_at: v.string(),
    created_by: v.optional(v.string()),
  })
    .index('by_fixture_id', ['fixture_id'])
    .index('by_domain', ['domain'])
    .index('by_active', ['is_active']),

  // Context Documents - Domain-specific context (like CLAUDE.md files)
  contextDocuments: defineTable({
    documentId: v.string(),           // Stable ID for references
    documentType: v.string(),         // 'domain' (future: 'user', 'organization')
    // Targeting
    domain: v.optional(v.string()),   // 'fashion', 'construction', 'mro', 'multi'
    // Content
    title: v.string(),
    content: v.string(),              // Markdown content
    // Categorization for selective loading
    categories: v.array(v.string()),  // ['terminology', 'workflows', 'procedures']
    tags: v.array(v.string()),        // ['denim', 'wash', 'qc']
    // For injection ordering (stable prefix)
    priority: v.number(),             // Higher = injected earlier (for caching)
    // Versioning
    version: v.number(),
    isActive: v.boolean(),
    // Metadata
    createdAt: v.string(),
    updatedAt: v.string(),
    createdBy: v.optional(v.string()),
    // Token tracking
    tokenCount: v.optional(v.number()),
  })
    .index('by_document_type', ['documentType'])
    .index('by_domain', ['domain'])
    .index('by_active_domain', ['isActive', 'domain'])
    .index('by_document_id', ['documentId']),
});
