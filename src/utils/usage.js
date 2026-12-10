// How much of each plan limit the current workspace uses.
export function countUsage(data) {
  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)
  return {
    brands: data.brands.length,
    postsPerMonth: data.posts.filter((post) => new Date(post.createdAt) >= monthStart).length,
    connectedAccounts: data.brands.reduce((total, brand) => total + (brand.accounts?.length || 0), 0),
  }
}
