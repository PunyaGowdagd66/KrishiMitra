-- KrishiMitra PostgreSQL Reference Seed Data
INSERT INTO crops (crop_name, crop_category, crop_description, season, growth_duration)
VALUES
  ('Paddy (Rice)', 'Cereal', 'Irrigated and rainfed Kharif staple grain.', 'Kharif', 120),
  ('Wheat', 'Cereal', 'Rabi winter cereal suited to alluvial and well-drained loamy soils.', 'Rabi', 135),
  ('Soybean', 'Oilseed & Pulse', 'Nitrogen-fixing Kharif oilseed thriving in black cotton soils.', 'Kharif', 100),
  ('Cotton', 'Fiber Cash Crop', 'Long-duration Kharif fiber crop adapted to deep black Vertisols.', 'Kharif', 165),
  ('Sugarcane', 'Commercial Crop', 'Annual cash crop requiring split fertigation.', 'Annual', 330),
  ('Tomato', 'Horticulture', 'High-value vegetable sensitive to waterlogging and early blight.', 'Rabi / Zaid', 95)
ON CONFLICT (crop_name) DO NOTHING;
