import { listCommunityPosts, POST_PAGE_SIZE } from './community.js'
import { getVideoReviews, getVideoReview } from './videoShare.js'

export const videoEntry = (review) => ({ kind: 'video', id: review.id, created_at: review.addedAt, user_id: review.userId, review })
export const feedKey = (entry) => `${entry.kind ?? 'post'}:${entry.id}`

// Paginate member content at the source so partner listings never occupy a slot.
export async function listCommunityFeed({ mine, photosOnly = false, search = '', cursor, limit = POST_PAGE_SIZE, signal } = {}, { posts = listCommunityPosts, videos = getVideoReviews } = {}) {
  const size = Math.min(POST_PAGE_SIZE, Math.max(1, limit))
  const [stories, reviews] = await Promise.all([
    posts({ mine, photosOnly, search, cursor, limit: size, signal }),
    photosOnly ? [] : videos({ userId: mine, search, cursor, limit: size, signal }),
  ])
  return [...stories, ...reviews.map(videoEntry)]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id))
    .slice(0, size)
}

export function guestPreview(rows, stories = 3) {
  return rows.filter(row => row.kind !== 'tour').slice(0, stories)
}

export async function getCommunityVideo(id, signal) {
  const review = await getVideoReview(id, signal)
  return review ? videoEntry(review) : null
}
