export type UserRole = 'farmer' | 'admin';

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  state: string;
  district: string;
  village: string;
  preferred_language?: string;
  farming_experience?: number;
  total_land_area?: number;
}

export interface Farm {
  id: number;
  user_id: number;
  farm_name: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  land_area: number;
  soil_type: string;
  irrigation_type: string;
  active_crop?: string;
  growth_stage?: string;
  sowing_date?: string;
  expected_harvest_date?: string;
  created_at: string;
}

export interface Crop {
  id: number;
  crop_name: string;
  crop_category: string;
  crop_description: string;
  season: string;
  growth_duration: number;
  ideal_ph_min: number;
  ideal_ph_max: number;
  water_requirement: string;
}

export interface SoilReport {
  id: number;
  farm_id: number;
  soil_ph: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  moisture: number;
  organic_carbon: number;
  report_file?: string;
  source: string;
  created_at: string;
}

export interface WeatherData {
  location: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  humidityPct: number;
  rainfallMm: number;
  rainfallProbabilityPct: number;
  windSpeedKmh: number;
  condition: string;
  source: string;
  isSampleData: boolean;
  alerts: Array<{ severity: 'warning' | 'info' | 'critical'; title: string; message: string }>;
  forecast: Array<{
    date: string;
    tempMinC: number;
    tempMaxC: number;
    rainProbPct: number;
    rainfallMm: number;
    humidityPct: number;
  }>;
}

export interface AgentTrace {
  agentName: string;
  status: 'completed' | 'fallback' | 'timed_out';
  durationMs: number;
  summary: string;
}

export interface RetrievedSource {
  chunkId: number;
  documentId: number;
  title: string;
  source: string;
  documentType: string;
  crop: string;
  content: string;
  score: number;
}

export interface StructuredAdvisory {
  problemUnderstanding: string;
  possibleCauses: string[];
  recommendedActions: string[];
  precautions: string[];
  whenToContactExpert: string;
  conflictResolutionNote?: string;
  language: string;
  aiProvider: string;
  isDemoMode: boolean;
  agentsUsed: AgentTrace[];
  sources: RetrievedSource[];
}

export interface MarketPriceRecord {
  id: number;
  crop_id: number;
  crop_name: string;
  crop_category: string;
  market_name: string;
  location: string;
  price: number;
  unit: string;
  demand_level: string;
  recorded_at: string;
  source: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  is_read: number;
  created_at: string;
}
