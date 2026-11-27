/** Set by our middleware, never populated from an incoming request header. */
export interface HttpRequestContext {
  performanceRequestId?: string;
}
