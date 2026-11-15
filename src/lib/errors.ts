/** An error whose message is safe and useful to show to the user. */
export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}

export function notFound(what: string): AppError {
  return new AppError(`${what} was not found.`, 404);
}
