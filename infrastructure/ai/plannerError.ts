/** A failure whose message may be shown to the couple. */
export class PlannerError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message)
    this.name = 'PlannerError'
  }
}
