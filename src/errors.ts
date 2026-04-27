/**
 * Thrown by detectBroker() when no registered BrokerConfig's detect()
 * function returns true for the given CSV headers.
 *
 * Carries the original headers array so the HTTP route handler can
 * include them in the 422 response without re-parsing the file.
 */
export class UnknownBrokerError extends Error {
  /** The original (trimmed, un-lowercased) headers extracted from the CSV. */
  public readonly headers: string[];

  constructor(headers: string[]) {
    super(
      `Unrecognized broker format. Headers found: [${headers.join(", ")}]`,
    );
    this.name = "UnknownBrokerError";
    this.headers = headers;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
