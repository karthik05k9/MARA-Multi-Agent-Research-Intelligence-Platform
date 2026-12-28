export interface JsonLLM {
  generateJson(
    prompt: string,
    schema?: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<string>;
}
