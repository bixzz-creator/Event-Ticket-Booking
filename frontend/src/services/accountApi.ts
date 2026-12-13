import { BookingWithEvent } from '../types/booking';
import {
  ChangePasswordPayload,
  PaymentsResponse,
  ProfileResponse,
  UpdateProfilePayload,
  UserProfile,
} from '../types/account';
import { DiscoveryEvent } from '../types/discovery';
import { apiRequest } from './api';
import { getMyBookingsApi } from './bookingsApi';
import { getRecentlyViewedApi, getWishlistApi } from './discoveryApi';

export function getMyProfileApi(): Promise<ProfileResponse> {
  return apiRequest<ProfileResponse>('/api/me/profile', {
    method: 'GET',
    auth: true,
  });
}

export function updateMyProfileApi(payload: UpdateProfilePayload): Promise<ProfileResponse> {
  return apiRequest<ProfileResponse>('/api/me/profile', {
    method: 'PUT',
    auth: true,
    body: payload,
  });
}

export function changeMyPasswordApi(
  payload: ChangePasswordPayload
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/api/me/password', {
    method: 'PUT',
    auth: true,
    body: payload,
  });
}

export function getMyPaymentsApi(): Promise<PaymentsResponse> {
  return apiRequest<PaymentsResponse>('/api/me/payments', {
    method: 'GET',
    auth: true,
  });
}

export async function loadAccountSnapshot(): Promise<{
  profile: UserProfile;
  wishlist: DiscoveryEvent[];
  recentlyViewed: DiscoveryEvent[];
  bookings: BookingWithEvent[];
  payments: PaymentsResponse;
}> {
  const [profileRes, wishlistRes, recentlyViewedRes, bookingsRes, paymentsRes] =
    await Promise.all([
      getMyProfileApi(),
      getWishlistApi(),
      getRecentlyViewedApi(),
      getMyBookingsApi(),
      getMyPaymentsApi(),
    ]);

  return {
    profile: profileRes.profile,
    wishlist: wishlistRes.items,
    recentlyViewed: recentlyViewedRes.items,
    bookings: bookingsRes.bookings,
    payments: paymentsRes,
  };
}
