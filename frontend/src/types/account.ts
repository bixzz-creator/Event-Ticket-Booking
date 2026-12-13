import { AuthUser } from './auth';
import { DiscoveryEvent } from './discovery';
import { BookingWithEvent } from './booking';

export interface UserProfile extends AuthUser {
  preferredCity: string | null;
  favoriteCategories: string[];
}

export interface ProfileResponse {
  profile: UserProfile;
}

export interface UpdateProfilePayload {
  name?: string;
  preferredCity?: string | null;
  favoriteCategories?: string[];
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface DemoPayment {
  id: number;
  bookingId: number | null;
  eventId: number;
  amount: number;
  currency: string;
  method: string;
  status: string;
  transactionRef: string;
  createdAt: string;
}

export interface PaymentsResponse {
  payments: DemoPayment[];
  notice: string;
}

export interface AccountSnapshot {
  profile: UserProfile;
  wishlist: DiscoveryEvent[];
  recentlyViewed: DiscoveryEvent[];
  bookings: BookingWithEvent[];
  payments: DemoPayment[];
  paymentsNotice: string;
}
