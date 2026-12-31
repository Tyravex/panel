export interface ServiceConsoleAvailability {
  supported: boolean;
  running: boolean;
  transport: "rcon" | "webrcon" | "stdin" | "telnet" | "none";
  reason?:
    | "STOPPED"
    | "STDIN_NOT_ENABLED"
    | "APPLICATION_INPUT"
    | "CONTROLS_REQUIRED"
    | "RCON_INPUT";
}
export interface ServiceConsoleResult {
  commandAccepted: boolean;
  reply?: string;
}
