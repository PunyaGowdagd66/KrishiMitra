import { useEffect, useState } from 'react';
import { MapPin, Plus, Trash2, Edit3 } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Crop, Farm } from '../types';

const SOIL_TYPES = [
  'Black Cotton (Vertisol)',
  'Alluvial Loam',
  'Red Laterite',
  'Medium Loam',
  'Sandy Loam',
  'Clay Loam',
];

const IRRIGATION_TYPES = ['Drip Irrigation', 'Sprinkler', 'Canal / Flood', 'Borewell', 'Rainfed'];

export function FarmsPage() {
  const { showToast } = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [farmName, setFarmName] = useState('');
  const [location, setLocation] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [landArea, setLandArea] = useState('');
  const [soilType, setSoilType] = useState(SOIL_TYPES[0]);
  const [irrigationType, setIrrigationType] = useState(IRRIGATION_TYPES[0]);
  const [cropId, setCropId] = useState('');
  const [sowingDate, setSowingDate] = useState(new Date().toISOString().slice(0, 10));

  const loadData = async () => {
    setLoading(true);
    try {
      const [fRes, cRes] = await Promise.all([
        apiRequest<{ farms: Farm[] }>('/api/farms'),
        apiRequest<{ crops: Crop[] }>('/api/crops'),
      ]);
      setFarms(fRes.farms);
      setCrops(cRes.crops);
      if (cRes.crops.length > 0 && !cropId) {
        setCropId(String(cRes.crops[0].id));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load farms', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const captureGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation unavailable. Enter coordinates manually.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(4));
        setLongitude(pos.coords.longitude.toFixed(4));
        showToast('GPS coordinates captured!', 'success');
      },
      () => {
        showToast('Location permission denied. Enter latitude/longitude manually.', 'info');
      }
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setFarmName('');
    setLocation('');
    setLatitude('');
    setLongitude('');
    setLandArea('');
    setSoilType(SOIL_TYPES[0]);
    setIrrigationType(IRRIGATION_TYPES[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await apiRequest(`/api/farms/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            farm_name: farmName,
            location,
            latitude: latitude ? Number(latitude) : null,
            longitude: longitude ? Number(longitude) : null,
            land_area: Number(landArea),
            soil_type: soilType,
            irrigation_type: irrigationType,
          }),
        });
        showToast('Farm updated successfully.', 'success');
      } else {
        await apiRequest('/api/farms', {
          method: 'POST',
          body: JSON.stringify({
            farm_name: farmName,
            location,
            latitude: latitude ? Number(latitude) : undefined,
            longitude: longitude ? Number(longitude) : undefined,
            land_area: Number(landArea),
            soil_type: soilType,
            irrigation_type: irrigationType,
            crop_id: cropId ? Number(cropId) : undefined,
            sowing_date: sowingDate,
          }),
        });
        showToast('New farm plot added!', 'success');
      }
      resetForm();
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save farm', 'error');
    }
  };

  const startEdit = (f: Farm) => {
    setEditingId(f.id);
    setFarmName(f.farm_name);
    setLocation(f.location);
    setLatitude(f.latitude != null ? String(f.latitude) : '');
    setLongitude(f.longitude != null ? String(f.longitude) : '');
    setLandArea(String(f.land_area));
    setSoilType(f.soil_type);
    setIrrigationType(f.irrigation_type);
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      await apiRequest(`/api/farms/${id}`, { method: 'DELETE' });
      showToast(`Deleted "${name}"`, 'info');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <DashboardLayout title="Farm Profile Management">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add / Edit Form */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6 h-fit">
          <h2 className="font-display text-lg font-semibold text-[#183B2B]">
            {editingId ? 'Edit Farm Plot' : 'Add Agricultural Field'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="farm-name" className="block text-xs font-medium mb-1">
                Farm / Plot Name
              </label>
              <input
                id="farm-name"
                type="text"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder="e.g., Sahyadri East Plot"
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>

            <div>
              <label htmlFor="farm-location" className="block text-xs font-medium mb-1">
                Village, District & State
              </label>
              <input
                id="farm-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Baramati, Pune, Maharashtra"
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="farm-lat" className="block text-xs font-medium mb-1">
                  Latitude
                </label>
                <input
                  id="farm-lat"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="18.1514"
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="farm-lon" className="block text-xs font-medium mb-1">
                  Longitude
                </label>
                <input
                  id="farm-lon"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="74.5768"
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={captureGps}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#347653] hover:underline"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Use Browser GPS Location</span>
            </button>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="farm-area" className="block text-xs font-medium mb-1">
                  Land Area (Acres)
                </label>
                <input
                  id="farm-area"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={landArea}
                  onChange={(e) => setLandArea(e.target.value)}
                  placeholder="3.5"
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="farm-soil" className="block text-xs font-medium mb-1">
                  Soil Type
                </label>
                <select
                  id="farm-soil"
                  value={soilType}
                  onChange={(e) => setSoilType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                >
                  {SOIL_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="farm-irrigation" className="block text-xs font-medium mb-1">
                Irrigation Method
              </label>
              <select
                id="farm-irrigation"
                value={irrigationType}
                onChange={(e) => setIrrigationType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
              >
                {IRRIGATION_TYPES.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>

            {!editingId && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#183B2B]/10">
                <div>
                  <label htmlFor="farm-crop" className="block text-xs font-medium mb-1">
                    Primary Crop
                  </label>
                  <select
                    id="farm-crop"
                    value={cropId}
                    onChange={(e) => setCropId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                  >
                    {crops.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.crop_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="farm-sow" className="block text-xs font-medium mb-1">
                    Sowing Date
                  </label>
                  <input
                    id="farm-sow"
                    type="date"
                    value={sowingDate}
                    onChange={(e) => setSowingDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{editingId ? 'Save Changes' : 'Add Farm Plot'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm font-medium"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Farms List */}
        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6 text-sm text-[#14231B]/60">
              Loading your registered farms...
            </div>
          ) : farms.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-8 text-center">
              <h3 className="font-display text-lg font-semibold text-[#183B2B]">No Farms Added Yet</h3>
              <p className="text-sm text-[#14231B]/70 mt-1">
                Add your first agricultural plot on the left to unlock soil, weather, and crop advisory context.
              </p>
            </div>
          ) : (
            farms.map((f) => (
              <div key={f.id} className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#183B2B]">{f.farm_name}</h3>
                    <div className="text-xs text-[#14231B]/65 mt-1">
                      {f.location} · <span className="font-mono tabular-nums">{f.land_area} acres</span> (
                      {(f.land_area * 0.4047).toFixed(2)} ha)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${f.farm_name}`}
                      onClick={() => startEdit(f)}
                      className="p-2 rounded-lg border border-[#183B2B]/15 text-[#183B2B] hover:bg-[#F5F7F3]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${f.farm_name}`}
                      onClick={() => handleDelete(f.id, f.farm_name)}
                      className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[#183B2B]/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[#14231B]/55 block">Soil Type</span>
                    <span className="font-medium text-[#183B2B]">{f.soil_type}</span>
                  </div>
                  <div>
                    <span className="text-[#14231B]/55 block">Irrigation</span>
                    <span className="font-medium text-[#183B2B]">{f.irrigation_type}</span>
                  </div>
                  <div>
                    <span className="text-[#14231B]/55 block">Active Crop</span>
                    <span className="font-medium text-[#347653]">{f.active_crop || 'Not assigned'}</span>
                  </div>
                  <div>
                    <span className="text-[#14231B]/55 block">Growth Stage</span>
                    <span className="font-medium text-[#183B2B]">{f.growth_stage || '—'}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
