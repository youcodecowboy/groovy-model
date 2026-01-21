import { NextRequest, NextResponse } from 'next/server';

interface ApproveRequest {
  runId: string;
  previousResult: unknown;
  approval: 'approved' | 'rejected' | 'modified';
  edits?: unknown;
  rejectionReason?: string;
  userComments?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: ApproveRequest = await request.json();
    const { runId, approval, rejectionReason } = body;

    if (approval === 'approved') {
      return NextResponse.json({
        runId,
        status: 'approved',
        message: 'Action plan approved and ready for execution',
      });
    } else if (approval === 'rejected') {
      return NextResponse.json({
        runId,
        status: 'rejected',
        message: rejectionReason || 'Action plan rejected by user',
      });
    } else {
      return NextResponse.json({
        runId,
        status: 'modified',
        message: 'Action plan modified and pending re-verification',
      });
    }
  } catch (error) {
    console.error('Approve error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error occurred' },
      { status: 500 }
    );
  }
}
