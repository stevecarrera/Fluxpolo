/**
 * Wrapper for Supabase queries that gracefully handles offline/errors
 */
export async function resilientQuery<T>(
  queryFn: () => Promise<{ data: T | null; error: any }>,
  fallbackFn?: () => Promise<T>,
  logPrefix: string = '[resilientQuery]'
): Promise<T | null> {
  // Try online query first if connected
  if (navigator.onLine) {
    try {
      const { data, error } = await queryFn();
      if (error) throw error;
      return data;
    } catch (error) {
      console.warn(`${logPrefix} Query failed:`, error);
    }
  }
  
  // Try fallback if provided
  if (fallbackFn) {
    try {
      return await fallbackFn();
    } catch (error) {
      console.error(`${logPrefix} Fallback failed:`, error);
    }
  }
  
  return null;
}
