import { listCommunityPosts, POST_PAGE_SIZE } from './community.js'
import { getVideoReviews, getVideoReview } from './videoShare.js'
import { supabase } from './supabaseClient.js'

export const videoEntry = (review) => ({ kind: 'video', id: review.id, created_at: review.addedAt, user_id: review.userId, review })
export const tourEntry = (tour) => ({ kind: 'tour', id: tour.id, created_at: tour.created_at, tour })
export const feedKey = (entry) => `${entry.kind ?? 'post'}:${entry.id}`

/**
 * Published tours for the feed, newest publication first, older than the
 * cursor. Tours are an extra in the feed: if they cannot be read (offline,
 * older database), the feed carries on with posts and videos.
 */
export async function listTourFeed({ search = '', cursor, limit = POST_PAGE_SIZE, signal } = {}) {
  try {
    let query = supabase.rpc('community_tour_feed', {
      p_before: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null, p_limit: limit, p_search: search,
    })
    if (signal) query = query.abortSignal(signal)
    const { data, error } = await query
    if (error) return []
    return data ?? []
  } catch {
    return []
  }
}

// Read every source; a global keyset cursor prevents dropping older entries
// when one source fills a page. Never duplicate posts into another table.
// "My posts" holds only the member's own posts and videos, never tours.
export async function listCommunityFeed({ mine, search = '', cursor, limit = POST_PAGE_SIZE, signal } = {}, { posts = listCommunityPosts, videos = getVideoReviews, tours = listTourFeed } = {}) {
  const size = Math.min(POST_PAGE_SIZE, Math.max(1, limit))
  const [stories, reviews, published] = await Promise.all([
    posts({ mine, search, cursor, limit: size, signal }),
    videos({ userId: mine, search, cursor, limit: size, signal }),
    mine ? [] : tours({ search, cursor, limit: size, signal }),
  ])
  return [...stories, ...reviews.map(videoEntry), ...published.map(tourEntry)]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id))
    .slice(0, size)
}

/**
 * What a signed-out visitor sees of a feed page: the first three members'
 * posts or videos (the rest need an account), and every published tour on the
 * page — tours are public listings, open to anyone on their own page anyway.
 */
export function guestPreview(rows, stories = 3) {
  let shown = 0
  return rows.filter((row) => row.kind === 'tour' || shown++ < stories)
}

export async function getCommunityVideo(id, signal) {
  const review = await getVideoReview(id, signal)
  return review ? videoEntry(review) : null
}
