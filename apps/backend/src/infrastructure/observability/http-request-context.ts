/** Set by our middleware, never populated from an incoming request header. */
export interface HttpRequestContext {
  performanceRequestId?: string;
  workspaceTiming?: {
    operation: string;
    serviceId: string;
    databaseMs: number;
    agentRoundTripMs: number;
    agentExecutionMs?: number;
    dockerMs?: number;
    cached?: boolean;
  };
}
