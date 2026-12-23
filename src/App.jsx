import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { MotionPreferenceProvider } from './motion/MotionPreference.jsx'
import { LanguageProvider } from './i18n/LanguageContext.jsx'
import { AuthProvider } from './auth/AuthContext.jsx'
import { ToastProvider } from './components/ui/Toast.jsx'
import PointerEffects from './components/ui/PointerEffects.jsx'
import SceneTransition from './components/ui/SceneTransition.jsx'
import MfaGate from './components/auth/MfaGate.jsx'
import { AccessProvider } from './auth/AccessContext.jsx'
import RequireAccess from './auth/RequireAccess.jsx'
import { LoginPromptProvider } from './auth/LoginPromptContext.jsx'
import { TripCartProvider } from './components/checkout/TripCartContext.jsx'
import Layout from './components/layout/Layout.jsx'
import RecoveryRedirect from './auth/RecoveryRedirect.jsx'
import Legacy3DRedirect from './components/explore/Legacy3DRedirect.jsx'

const TripCheckout = lazy(() => import('./pages/TripCheckout.jsx'))
const Landing = lazy(() => import('./pages/Landing.jsx'))
const ExploreHub = lazy(() => import('./pages/ExploreHub.jsx'))
const ExplorePlace = lazy(() => import('./pages/ExplorePlace.jsx'))
const PlaceDetail = lazy(() => import('./pages/PlaceDetail.jsx'))
const CityPage = lazy(() => import('./pages/CityPage.jsx'))
const EventsPage = lazy(() => import('./pages/EventsPage.jsx'))
const EventPage = lazy(() => import('./pages/EventsPage.jsx').then((m) => ({ default: m.EventPage })))
const OffersPage = lazy(() => import('./pages/OffersPage.jsx'))
const Planner = lazy(() => import('./pages/Planner.jsx'))
const ShareVideo = lazy(() => import('./pages/ShareVideo.jsx'))
const Community = lazy(() => import('./pages/Community.jsx'))
const NearbyEats = lazy(() => import('./pages/NearbyEats.jsx'))
const SavedTrips = lazy(() => import('./pages/SavedTrips.jsx'))
const SavedPlaces = lazy(() => import('./pages/SavedPlaces.jsx'))
const SharedTrip = lazy(() => import('./pages/SharedTrip.jsx'))
const LiveTrip = lazy(() => import('./pages/LiveTrip.jsx'))
const BookingRoom = lazy(() => import('./pages/BookingRoom.jsx'))
const BookingReturn = lazy(() => import('./pages/BookingReturn.jsx'))
const MyBookings = lazy(() => import('./pages/MyBookings.jsx'))
const InfoPage = lazy(() => import('./pages/InfoPage.jsx'))
const PhotoCredits = lazy(() => import('./pages/PhotoCredits.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))
const BookingPayment = lazy(() => import('./pages/BookingPayment.jsx'))
const TourPayment = lazy(() => import('./pages/TourPayment.jsx'))
const BusSearch = lazy(() => import('./pages/BusSearch.jsx'))
const Flights = lazy(() => import('./pages/Flights.jsx'))
const Tickets = lazy(() => import('./pages/Tickets.jsx'))
const FlightTicket = lazy(() => import('./pages/FlightTicket.jsx'))
const BusTrip = lazy(() => import('./pages/BusTrip.jsx'))
const BusRoundtrip = lazy(() => import('./pages/BusRoundtrip.jsx'))
const BusRoundtripTicket = lazy(() => import('./pages/BusRoundtripTicket.jsx'))
const BusTicket = lazy(() => import('./pages/BusTicket.jsx'))
const BusPartner = lazy(() => import('./pages/BusPartner.jsx'))
const BusOperators = lazy(() => import('./pages/BusOperators.jsx'))
const BusOperatorProfile = lazy(() => import('./pages/BusOperators.jsx').then((m) => ({ default: m.BusOperatorProfile })))
const BusPartnership = lazy(() => import('./pages/BusOperators.jsx').then((m) => ({ default: m.BusPartnership })))
const Partner = lazy(() => import('./pages/Partner.jsx'))
const TourPartner = lazy(() => import('./pages/TourPartner.jsx'))
const PartnerLanding = lazy(() => import('./pages/PartnerLanding.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))
const PasswordRecovery = lazy(() => import('./pages/PasswordRecovery.jsx'))
const TourPage = lazy(() => import('./pages/TourPage.jsx'))
const Permissions = lazy(() => import('./pages/Permissions.jsx'))
const AdminLayout = lazy(() => import('./components/admin/AdminLayout.jsx'))
const Account = lazy(() => import('./pages/Account.jsx'))
const AuthConfirmation = lazy(() => import('./pages/AuthConfirmation.jsx'))
const AuthCallback = lazy(() => import('./pages/AuthCallback.jsx'))
const ZaloCallback = lazy(() => import('./pages/ZaloCallback.jsx'))

function PageFallback() {
  return <div role="status" className="mx-auto max-w-[1180px] px-5 py-16 text-center font-utility text-sm text-ink-muted"><span className="route-bar" aria-hidden="true" />Đang tải… / Loading…</div>
}

function App() {
  return (
    <MotionPreferenceProvider>
      <LanguageProvider>
        <ToastProvider>
        <AuthProvider>
          <TripCartProvider>
          <LoginPromptProvider>
          <AccessProvider>
          <RecoveryRedirect />
          <PointerEffects />
          <SceneTransition />
          <MfaGate />
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* The administration area has its own frame, apart from the traveller
                  site; the admin page checks the account against the database. */}
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<Admin />} />
              </Route>
              <Route element={<Layout />}>
                <Route path="/forgot-password" element={<PasswordRecovery key="forgot" />} />
                <Route path="/auth/confirm" element={<AuthConfirmation />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/auth/zalo" element={<ZaloCallback />} />
                <Route path="/reset-password" element={<PasswordRecovery key="reset" reset />} />
                <Route path="/" element={<Landing />} />
                <Route path="/explore" element={<ExploreHub />} />
                <Route path="/explore/3d/:id" element={<ExplorePlace />} />
                {/* The 3D explorer's first addresses, kept working for links already shared. */}
                <Route path="/kham-pha-3d" element={<Legacy3DRedirect />} />
                <Route path="/kham-pha-3d/:id" element={<Legacy3DRedirect />} />
                <Route path="/place/:id" element={<PlaceDetail />} />
                <Route path="/thanh-pho/:cityId" element={<CityPage />} />
                <Route path="/su-kien" element={<EventsPage />} />
                <Route path="/su-kien/:id" element={<EventPage />} />
                <Route path="/uu-dai" element={<OffersPage />} />
                <Route path="/checkout" element={<RequireAccess><TripCheckout /></RequireAccess>} />
                <Route path="/checkout/order/:orderId" element={<RequireAccess><TripCheckout /></RequireAccess>} />
                <Route path="/plan" element={<Planner />} />
                <Route path="/nearby" element={<NearbyEats />} />
                <Route path="/trips" element={<RequireAccess><SavedTrips /></RequireAccess>} />
                <Route path="/saved" element={<RequireAccess><SavedPlaces /></RequireAccess>} />
                <Route path="/trip/:id" element={<SharedTrip />} />
                <Route path="/live/:id" element={<RequireAccess><LiveTrip /></RequireAccess>} />
                <Route path="/bookings" element={<RequireAccess><MyBookings /></RequireAccess>} />
                <Route path="/booking/return" element={<BookingReturn />} />
                <Route path="/booking/:placeId" element={<BookingRoom />} />
                <Route path="/pay/:bookingId" element={<RequireAccess><BookingPayment /></RequireAccess>} />
                <Route path="/pay/tour/:reservationId" element={<RequireAccess><TourPayment /></RequireAccess>} />
                <Route path="/bus" element={<BusSearch />} />
                <Route path="/tickets" element={<Tickets />} />
                <Route path="/flights" element={<Flights />} />
                <Route path="/flights/ticket/:ticketId" element={<RequireAccess><FlightTicket /></RequireAccess>} />
                <Route path="/bus/operators" element={<BusOperators />} />
                <Route path="/bus/operators/:operatorId" element={<BusOperatorProfile />} />
                <Route path="/hop-tac/nha-xe" element={<BusPartnership />} />
                <Route path="/bus/roundtrip" element={<BusRoundtrip />} />
                <Route path="/bus/roundtrip/ticket/:orderId" element={<RequireAccess><BusRoundtripTicket /></RequireAccess>} />
                <Route path="/bus/trip/:tripId" element={<BusTrip />} />
                <Route path="/bus/ticket/:ticketId" element={<RequireAccess><BusTicket /></RequireAccess>} />
                <Route path="/share" element={<ShareVideo />} />
                <Route path="/community" element={<Community />} />
                <Route path="/community/:postId" element={<Community />} />
                <Route path="/community/video/:videoId" element={<Community />} />
                <Route path="/about" element={<InfoPage page="about" />} />
                <Route path="/careers" element={<InfoPage page="careers" />} />
                <Route path="/blog" element={<InfoPage page="blog" />} />
                <Route path="/help" element={<InfoPage page="help" />} />
                <Route path="/contact" element={<InfoPage page="contact" />} />
                <Route path="/terms" element={<InfoPage page="terms" />} />
                <Route path="/privacy" element={<InfoPage page="privacy" />} />
                <Route path="/ghi-cong-anh" element={<PhotoCredits />} />
                <Route path="/permissions" element={<Permissions />} />
                <Route path="/account" element={<RequireAccess><Account /></RequireAccess>} />
                <Route path="/partner" element={<RequireAccess><Partner /></RequireAccess>} />
                {/* Tours are chosen inside the planner and listed with the
                    other bookings; the old addresses still lead there. */}
                <Route path="/tours" element={<Navigate to="/plan" replace />} />
                <Route path="/tour/:id" element={<TourPage />} />
                <Route path="/my-tours" element={<Navigate to="/bookings#tours" replace />} />
                <Route path="/partner/tours" element={<RequireAccess><TourPartner /></RequireAccess>} />
                <Route path="/partner/bus" element={<RequireAccess><BusPartner /></RequireAccess>} />
                <Route path="/hop-tac" element={<PartnerLanding />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
          </AccessProvider>
          </LoginPromptProvider>
          </TripCartProvider>
        </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </MotionPreferenceProvider>
  )
}

export default App
