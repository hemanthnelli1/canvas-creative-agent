import type { AgentAnswer, AgentArtifact, AgentInputRequest, AgentOperation, AgentRequest } from '@fal-ai/client';

export type Attachment = { name: string; url: string; mime: string; artifactId?: string };
export type Snapshot = {
  id: string; conversationId: string; phase: string; status: string;
  sequence: number; text: string; artifacts: AgentArtifact[];
  operations: AgentOperation[]; pending: AgentInputRequest[]; error?: string;
  pendingSubmission?: string;
};
export type CreateCommand = { key: string; prompt: string; conversationId?: string; attachments: Attachment[] };
export type AnswerCommand = { key: string; responseId: string; inputId: string; answer: AgentAnswer };
export type Turn = { id: string; command: CreateCommand; snapshot?: Snapshot; error?: string; pendingAnswer?: AnswerCommand };
export type Conversation = { id: string; title: string; updatedAt: number; turns: Turn[] };
export type StreamEvent = { snapshot: Snapshot } | { error: string };
export type { AgentRequest, AgentAnswer, AgentArtifact, AgentInputRequest };
