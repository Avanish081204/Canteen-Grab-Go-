import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { setActiveTable, setOrderType } from "./lib/store";
import Header from "./components/Header";
import Index from "./pages/Index";
import Offers from "./pages/Offers";
import Menu from "./pages/Menu";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Success from "./pages/Success";
import Display from "./pages/Display";
import StaffCode from "./pages/StaffCode";
import StaffLogin from "./pages/StaffLogin";
import StaffDashboard from "./pages/StaffDashboard";
import AdminMenu from "./pages/AdminMenu";
import AdminInventory from "./pages/AdminInventory";
import AdminAnalytics from "./pages/AdminAnalytics";
import AdminCoupons from "./pages/AdminCoupons";
import AdminUsers from "./pages/AdminUsers";
import AdminCalendar from "./pages/AdminCalendar";
import TrackOrder from "./pages/TrackOrder";
import CanteenQR from "./pages/CanteenQR";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";
import Reviews from "./pages/Reviews";
import Help from "./pages/Help";
import About from "./pages/About";
import Feedback from "./pages/Feedback";
import ScrollRestoration from "./components/ScrollRestoration";
import ProtectedRoute from "./components/ProtectedRoute";
import { NotificationProvider } from "./context/NotificationContext";
import { ThemeProvider } from "next-themes";

const queryClient = new QueryClient();

/**
 * Syncs Table QR vs General Counter / Website default order mode:
 * - Visiting `/?table=Table 3` sets active table & defaults orderType to `dine-in`
 * - Visiting `/?source=counter` clears table & defaults orderType to `take-away`
 */
function TableSessionInitializer() {
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tableParam = params.get('table');
    const sourceParam = params.get('source');

    if (tableParam && tableParam.trim()) {
      setActiveTable(tableParam.trim());
    } else if (sourceParam === 'counter') {
      setActiveTable(null);
      setOrderType('take-away');
    }
  }, [location.search]);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <Toaster />
        <Sonner position="top-center" richColors />
        <BrowserRouter>
          <TableSessionInitializer />
          <NotificationProvider>
            <ScrollRestoration />
            <Header />
            <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/menu" element={<Navigate to="/" replace />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/success/:token" element={<Success />} />
            <Route path="/track" element={<TrackOrder />} />
            <Route path="/track/:token" element={<TrackOrder />} />
            <Route path="/track-order" element={<TrackOrder />} />
            <Route path="/track-order/:token" element={<TrackOrder />} />
            <Route path="/order/:token" element={<TrackOrder />} />
            <Route path="/display" element={<Display />} />
            <Route path="/qr" element={<CanteenQR />} />
            <Route path="/canteen-qr" element={<CanteenQR />} />
            <Route path="/table-qr" element={<CanteenQR />} />
            <Route path="/staff-code" element={<StaffCode />} />
            <Route path="/staff/login" element={<StaffLogin />} />
            <Route
              path="/staff/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin', 'staff']}>
                  <StaffDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/menu"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminMenu />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/inventory"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminInventory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/analytics"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminAnalytics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/coupons"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminCoupons />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminUsers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/calendar"
              element={
                <ProtectedRoute allowedRoles={['admin', 'staff']}>
                  <AdminCalendar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/calendar"
              element={
                <ProtectedRoute allowedRoles={['admin', 'staff']}>
                  <AdminCalendar />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/help" element={<Help />} />
            <Route path="/about" element={<About />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </NotificationProvider>
      </BrowserRouter>
    </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
