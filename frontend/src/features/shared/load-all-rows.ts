type QueryResult<T> = { data: T[] | null; error: { message: string } | null }

export async function loadAllRows<T>(
  loadPage: (from: number, to: number) => PromiseLike<QueryResult<T>>,
  pageSize = 500,
): Promise<QueryResult<T>> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await loadPage(from, from + pageSize - 1)
    if (error) return { data: rows.length ? rows : null, error }
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) break
  }
  return { data: rows, error: null }
}
