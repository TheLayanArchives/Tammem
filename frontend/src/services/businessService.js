import { apiRequest } from './apiClient';
import { fetchBusinesses as fetchDemoBusinesses } from '../data/mockBusinesses';

export async function fetchBusinesses(demo) {
  if (demo) return fetchDemoBusinesses(demo);
  const data = await apiRequest('/businesses/');
  return data.businesses;
}

export async function createBusiness({ name }) {
  const data = await apiRequest('/businesses/', {
    method: 'POST',
    body: { business_name: name },
  });
  return data.business;
}

export async function getBusiness(businessId) {
  const data = await apiRequest(`/businesses/${encodeURIComponent(businessId)}/`);
  return data.business;
}
