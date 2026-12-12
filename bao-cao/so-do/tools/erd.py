"""Hình 3.21 – 3.22: entity–relationship diagrams. Tables, the columns shown and
each table's position are chosen by hand; columns and keys were read from the
schema produced by all migrations."""
import sys
from dio import Diagram, ENTITY, FIELD

OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
ROW = 24
W = 250
ONE_MANY = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=ERmany;startArrow=ERmandOne;endFill=0;startFill=0;endSize=10;startSize=10;'
ONE_ONE = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=ERmandOne;startArrow=ERmandOne;endFill=0;startFill=0;endSize=10;startSize=10;'
LOGICAL = ONE_MANY + 'dashed=1;'


class Erd:
    def __init__(self, name, w, h):
        self.d = Diagram(name, w, h)

    def table(self, name, x, y, fields, w=W):
        tid = self.d.vertex(name, x, y, w, 28 + ROW * len(fields), ENTITY)
        for i, f in enumerate(fields):
            style = FIELD + ('fontStyle=4;' if f.startswith('PK') else '')
            self.d.vertex(f, 0, 28 + i * ROW, w, ROW, style, parent=tid)
        return tid

    def rel(self, one, many, style=ONE_MANY, exit=None, entry=None, points=()):
        self.d.edge(one, many, '', style, exit=exit, entry=entry, points=points)


def travel():
    e = Erd('3.21-csdl-du-khach-cong-dong', 1640, 1180)
    t = e.table
    users = t('auth.users', 690, 470, ['PK id', 'email', 'raw_user_meta_data', 'created_at'])
    itin = t('itineraries', 40, 40, ['PK id', 'FK user_id', 'city_id', 'duration, people, budget', 'days (jsonb)', 'is_public'])
    room = t('live_trip_rooms', 40, 300, ['PK id', 'FK itinerary_id', 'FK owner_id', 'invite_hash', 'expires_at'])
    member = t('live_trip_members', 40, 560, ['PK, FK room_id', 'PK, FK user_id', 'name', 'revoked'])
    loc = t('live_trip_locations', 40, 790, ['PK, FK room_id', 'PK, FK user_id', 'lat, lng', 'updated_at'])
    saved = t('saved_places', 370, 40, ['PK id', 'FK user_id', 'place_id'])
    wheel = t('user_wheel_items', 370, 220, ['PK, FK user_id', 'items'])
    notif = t('notifications', 370, 800, ['PK id', 'FK user_id', 'kind, title, body', 'read_at', 'email_status'])
    conv = t('assistant_conversations', 690, 800, ['PK id', 'FK user_id', 'title', 'state (jsonb)', 'updated_at'])
    known = t('known_places', 690, 40, ['PK place_id', 'name, address, city', 'lat, lng', 'rating, rating_count', 'hours'])
    alias = t('place_aliases', 690, 300, ['PK alias', 'FK place_id', 'hits'])
    review = t('place_reviews', 1020, 40, ['PK id', 'place_id', 'FK user_id', 'rating, comment', 'hidden'])
    video = t('video_reviews', 1020, 260, ['PK id', 'FK user_id', 'video_url, platform', 'place_name, google_place_id'])
    post = t('community_posts', 1020, 520, ['PK id', 'FK user_id', 'body', 'place_name, lat, lng', 'photo_paths'])
    comment = t('community_comments', 1020, 800, ['PK id', 'FK post_id', 'FK user_id', 'body'])
    report = t('content_reports', 1350, 520, ['PK id', 'FK reporter', 'target_kind, target_id', 'reason, status'])
    r = e.rel
    r(users, itin, exit=(0, 0.2), entry=(1, 0.93), points=[(345, 494), (345, 200)])
    r(itin, room)
    r(room, member)
    r(member, loc)
    r(users, room, exit=(0, 0.45), entry=(1, 0.3), points=[(520, 524), (520, 343)])
    r(users, member, exit=(0, 0.7), entry=(1, 0.5), points=[(540, 554), (540, 622)])
    r(users, saved, exit=(0.15, 0), entry=(1, 0.6), points=[(727, 420), (640, 420), (640, 98)])
    r(users, wheel, ONE_ONE, exit=(0.3, 0), entry=(1, 0.6), points=[(765, 440), (660, 440), (660, 262)])
    r(users, notif, exit=(0.15, 1), entry=(0.5, 0), points=[(727, 640), (495, 640)])
    r(users, conv, exit=(0.5, 1))
    r(known, alias)
    r(known, saved, LOGICAL, exit=(0, 0.3), entry=(1, 0.3))
    r(known, review, LOGICAL, exit=(1, 0.3), entry=(0, 0.3))
    r(users, review, exit=(1, 0.15), entry=(0, 0.75), points=[(980, 484), (980, 152)])
    r(users, video, exit=(1, 0.4), entry=(0, 0.6), points=[(990, 523), (990, 352)])
    r(users, post, exit=(1, 0.7), entry=(0, 0.3))
    r(post, comment)
    r(users, comment, exit=(0.85, 1), entry=(0, 0.5), points=[(902, 700), (980, 700), (980, 863)])
    r(users, report, exit=(0.95, 1), entry=(0.5, 1), points=[(927, 740), (1475, 740)])
    return e.d


def booking():
    e = Erd('3.22-csdl-dat-cho-doi-tac', 1660, 1300)
    t = e.table
    terms = t('partner_terms', 40, 40, ['PK version', 'kind', 'commission_pct', 'payout_days'])
    app = t('partner_applications', 370, 40, ['PK id', 'FK user_id', 'hotel_name, city', 'status, review_note', 'FK property_id', 'FK terms_version'])
    prop = t('properties', 700, 40, ['PK id', 'hotel_place_id', 'name, city', 'inventory_enabled, active', 'FK terms_version'])
    mgr = t('property_managers', 1030, 40, ['PK, FK property_id', 'PK, FK user_id', 'role (owner / staff)'])
    users = t('auth.users', 1370, 40, ['PK id', 'email'])
    payout = t('property_payouts', 1030, 230, ['PK, FK property_id', 'bank_name', 'account_number'])
    roomi = t('room_inventory', 700, 300, ['PK id', 'FK property_id', 'name, capacity', 'quantity, nightly_price'])
    cal = t('room_calendar', 370, 300, ['PK, FK room_id', 'PK stay_date', 'quantity, nightly_price'])
    book = t('bookings', 700, 500, ['PK id', 'FK user_id', 'hotel_place_id, room_key', 'check_in, check_out', 'total_price, payment_code', 'payment_status', 'fulfillment_status', 'FK settlement_id'])
    tx = t('payment_transactions', 1030, 500, ['PK id', 'provider', 'FK booking_id', 'FK reservation_id', 'amount, outcome'])
    settle = t('settlements', 370, 560, ['PK id', 'FK property_id', 'FK operator_id', 'gross, commission, net', 'status'])
    review = t('reviews', 1370, 500, ['PK id', 'FK user_id', 'kind', 'FK booking_id', 'FK reservation_id', 'rating, reply'])
    op = t('tour_operators', 40, 860, ['PK id', 'FK applicant_id', 'name, status', 'FK terms_version'])
    tm = t('tour_members', 40, 1080, ['PK, FK operator_id', 'PK, FK user_id', 'role'])
    tour = t('tours', 370, 860, ['PK id', 'FK operator_id', 'title, destination', 'published'])
    dep = t('tour_departures', 700, 860, ['PK id', 'FK tour_id', 'starts_at, capacity', 'price', 'FK guide_id'])
    res = t('tour_reservations', 1030, 860, ['PK id', 'FK departure_id', 'FK user_id', 'seats, total_price', 'status, payment_status', 'FK settlement_id'])
    r = e.rel
    r(terms, app, exit=(1, 0.3), entry=(0, 0.3))
    r(prop, app, exit=(0, 0.6), entry=(1, 0.6))
    r(prop, mgr, exit=(1, 0.4), entry=(0, 0.4))
    r(users, mgr, exit=(0, 0.5), entry=(1, 0.5))
    r(prop, payout, ONE_ONE, exit=(1, 0.85), entry=(0, 0.5), points=[(990, 175), (990, 289)])
    r(prop, roomi)
    r(roomi, cal, exit=(0, 0.5), entry=(1, 0.5))
    r(prop, book, LOGICAL, exit=(0.15, 1), entry=(0.15, 0), points=[(737, 280), (680, 280), (680, 480), (737, 480)])
    r(book, tx, exit=(1, 0.3), entry=(0, 0.4))
    r(res, tx, exit=(0.5, 0), entry=(0.5, 1))
    r(settle, book, exit=(1, 0.5), entry=(0, 0.75))
    r(prop, settle, exit=(0, 0.85), entry=(0.5, 0), points=[(660, 172), (660, 530), (495, 530)])
    r(book, review, exit=(1, 0.85), entry=(0, 0.6), points=[(990, 690), (990, 780), (1330, 780), (1330, 593)])
    r(users, review, exit=(0.5, 1))
    r(terms, op, exit=(0.5, 1), entry=(0.5, 0))
    r(op, tm)
    r(op, tour, exit=(1, 0.4), entry=(0, 0.4))
    r(op, settle, exit=(1, 0.15), entry=(0, 0.7), points=[(330, 885), (330, 660)])
    r(tour, dep, exit=(1, 0.4), entry=(0, 0.4))
    r(dep, res, exit=(1, 0.4), entry=(0, 0.4))
    r(settle, res, exit=(0.5, 1), entry=(0.25, 1), points=[(495, 820), (330, 820), (330, 1250), (1092, 1250)])
    r(res, review, exit=(1, 0.5), entry=(0.5, 1))
    return e.d


if __name__ == '__main__':
    for build in [travel, booking]:
        print(build().save(OUT))
