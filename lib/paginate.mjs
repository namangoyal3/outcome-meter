/** Collect every page until has_more is false, or until max pages, and say which. */
export async function collectPages(fetchPage, { max = 100 } = {}) {
  const data = [];
  let after = null;
  for (let i = 0; i < max; i++) {
    const page = await fetchPage(after);
    const rows = page?.data || [];
    data.push(...rows);
    if (!page?.has_more) return { data, pages: i + 1, complete: true };
    after = rows[rows.length - 1]?.id;
    if (!after) return { data, pages: i + 1, complete: false };
  }
  return { data, pages: max, complete: false };
}
