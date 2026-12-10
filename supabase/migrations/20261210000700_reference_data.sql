-- BeenThere: production reference data (countries, launch cities, neighbourhoods,
-- categories, rating dimensions, photo categories, facilities).
-- This is real taxonomy/geography, not user content. Add rows to expand.
set search_path = public, extensions;

insert into public.countries (code, name, currency) values
  ('GH', 'Ghana', 'GHS')
on conflict (code) do nothing;

insert into public.cities (country_code, name, slug, center, default_zoom, timezone, sort_order) values
  ('GH', 'Accra',  'accra',  st_setsrid(st_makepoint(-0.1870, 5.6037), 4326)::geography, 12, 'Africa/Accra', 1),
  ('GH', 'Kumasi', 'kumasi', st_setsrid(st_makepoint(-1.6244, 6.6885), 4326)::geography, 13, 'Africa/Accra', 2)
on conflict (slug) do nothing;

insert into public.areas (city_id, name, slug)
select c.id, a.name, a.slug
from public.cities c
join (values
  ('accra', 'Osu', 'osu'), ('accra', 'East Legon', 'east-legon'), ('accra', 'Airport Residential', 'airport-residential'),
  ('accra', 'Airport City', 'airport-city'), ('accra', 'Cantonments', 'cantonments'), ('accra', 'Labone', 'labone'),
  ('accra', 'Labadi', 'labadi'), ('accra', 'Dzorwulu', 'dzorwulu'), ('accra', 'Spintex', 'spintex'),
  ('accra', 'Jamestown', 'jamestown'), ('accra', 'Ridge', 'ridge'), ('accra', 'Adabraka', 'adabraka'),
  ('accra', 'Asylum Down', 'asylum-down'), ('accra', 'Roman Ridge', 'roman-ridge'), ('accra', 'Abelemkpe', 'abelemkpe'),
  ('accra', 'North Legon', 'north-legon'), ('accra', 'Madina', 'madina'), ('accra', 'Teshie', 'teshie'),
  ('accra', 'Nungua', 'nungua'), ('accra', 'Tesano', 'tesano'), ('accra', 'Dansoman', 'dansoman'),
  ('accra', 'Kaneshie', 'kaneshie'), ('accra', 'Achimota', 'achimota'), ('accra', 'Adenta', 'adenta'),
  ('accra', 'Haatso', 'haatso'), ('accra', 'Kokomlemle', 'kokomlemle'), ('accra', 'Ringway Estates', 'ringway-estates'),
  ('accra', 'Kanda', 'kanda'), ('accra', 'Trasacco', 'trasacco'), ('accra', 'Makola', 'makola'),
  ('kumasi', 'Adum', 'adum'), ('kumasi', 'Asokwa', 'asokwa'), ('kumasi', 'Ahodwo', 'ahodwo'),
  ('kumasi', 'Nhyiaeso', 'nhyiaeso'), ('kumasi', 'Danyame', 'danyame'), ('kumasi', 'Bantama', 'bantama'),
  ('kumasi', 'Kejetia', 'kejetia'), ('kumasi', 'Asafo', 'asafo'), ('kumasi', 'Santasi', 'santasi'),
  ('kumasi', 'Ayigya', 'ayigya'), ('kumasi', 'Ayeduase', 'ayeduase'), ('kumasi', 'Bomso', 'bomso'),
  ('kumasi', 'Patasi', 'patasi'), ('kumasi', 'Atonsu', 'atonsu'), ('kumasi', 'Kwadaso', 'kwadaso'),
  ('kumasi', 'Suame', 'suame'), ('kumasi', 'Tafo', 'tafo'), ('kumasi', 'Manhyia', 'manhyia'),
  ('kumasi', 'KNUST', 'knust')
) as a(city_slug, name, slug) on a.city_slug = c.slug
on conflict (city_id, slug) do nothing;

insert into public.categories (slug, name, plural_name, description, sort_order) values
  ('restaurants',   'Restaurant',          'Restaurants',          'Chop bars to fine dining', 1),
  ('cafes',         'Café',                'Cafés',                'Coffee, pastries and somewhere to sit', 2),
  ('bars-lounges',  'Bar or lounge',       'Bars & lounges',       'Drinks, music and late nights', 3),
  ('hotels',        'Hotel or resort',     'Hotels & resorts',     'Places to stay', 4),
  ('beaches',       'Beach',               'Beaches',              'Sand, sea and beach spots', 5),
  ('parks',         'Park',                'Parks',                'Green, open public spaces', 6),
  ('attractions',   'Attraction',          'Attractions',          'Landmarks, museums, galleries and sights', 7),
  ('shopping',      'Shopping centre',     'Shopping',             'Malls, markets and shops', 8),
  ('entertainment', 'Entertainment venue', 'Entertainment',        'Cinemas, theatres, live music and events', 9),
  ('gyms',          'Gym',                 'Gyms',                 'Gyms and fitness studios', 10),
  ('recreation',    'Recreational space',  'Recreation',           'Courts, pools, games and play', 11),
  ('other',         'Other destination',   'Other destinations',   'Anything else worth visiting', 99)
on conflict (slug) do nothing;

insert into public.rating_dimensions (slug, name, description) values
  ('food',        'Food quality',   'Taste, freshness and portions'),
  ('drinks',      'Drinks',         'Quality and range of drinks'),
  ('service',     'Service',        'Friendliness and speed of staff'),
  ('cleanliness', 'Cleanliness',    'Tables, washrooms and surroundings'),
  ('atmosphere',  'Atmosphere',     'Vibe, music, décor and comfort'),
  ('value',       'Value for money','What you get for what you pay'),
  ('rooms',       'Rooms',          'Comfort and condition of rooms'),
  ('safety',      'Safety',         'How safe it felt'),
  ('facilities',  'Facilities',     'Washrooms, seating, parking and amenities'),
  ('equipment',   'Equipment',      'Range and condition of equipment')
on conflict (slug) do nothing;

insert into public.category_rating_dimensions (category_id, dimension, sort_order)
select c.id, d.dim, d.ord
from public.categories c
join (values
  ('restaurants', 'food', 1), ('restaurants', 'service', 2), ('restaurants', 'atmosphere', 3), ('restaurants', 'value', 4), ('restaurants', 'cleanliness', 5),
  ('cafes', 'food', 1), ('cafes', 'drinks', 2), ('cafes', 'service', 3), ('cafes', 'atmosphere', 4), ('cafes', 'value', 5),
  ('bars-lounges', 'drinks', 1), ('bars-lounges', 'atmosphere', 2), ('bars-lounges', 'service', 3), ('bars-lounges', 'value', 4), ('bars-lounges', 'cleanliness', 5),
  ('hotels', 'rooms', 1), ('hotels', 'service', 2), ('hotels', 'cleanliness', 3), ('hotels', 'facilities', 4), ('hotels', 'value', 5),
  ('beaches', 'cleanliness', 1), ('beaches', 'safety', 2), ('beaches', 'atmosphere', 3), ('beaches', 'facilities', 4), ('beaches', 'value', 5),
  ('parks', 'cleanliness', 1), ('parks', 'safety', 2), ('parks', 'facilities', 3), ('parks', 'atmosphere', 4),
  ('attractions', 'atmosphere', 1), ('attractions', 'facilities', 2), ('attractions', 'value', 3), ('attractions', 'service', 4),
  ('shopping', 'value', 1), ('shopping', 'service', 2), ('shopping', 'cleanliness', 3), ('shopping', 'facilities', 4),
  ('entertainment', 'atmosphere', 1), ('entertainment', 'service', 2), ('entertainment', 'value', 3), ('entertainment', 'facilities', 4),
  ('gyms', 'equipment', 1), ('gyms', 'cleanliness', 2), ('gyms', 'service', 3), ('gyms', 'value', 4),
  ('recreation', 'facilities', 1), ('recreation', 'safety', 2), ('recreation', 'value', 3), ('recreation', 'cleanliness', 4),
  ('other', 'service', 1), ('other', 'value', 2)
) as d(cat, dim, ord) on d.cat = c.slug
on conflict do nothing;

insert into public.photo_categories (slug, name, sort_order) values
  ('food', 'Food', 1), ('drinks', 'Drinks', 2), ('interior', 'Interior', 3), ('exterior', 'Exterior', 4),
  ('menu', 'Menu & prices', 5), ('facilities', 'Facilities', 6), ('view', 'Views', 7), ('rooms', 'Rooms', 8),
  ('other', 'Other', 99)
on conflict (slug) do nothing;

insert into public.facilities (slug, name, sort_order) values
  ('parking', 'Parking', 1), ('wifi', 'Wi-Fi', 2), ('air_conditioning', 'Air conditioning', 3),
  ('outdoor_seating', 'Outdoor seating', 4), ('wheelchair_access', 'Wheelchair access', 5),
  ('restrooms', 'Washrooms', 6), ('card_payments', 'Card payments', 7), ('mobile_money', 'Mobile money', 8),
  ('generator_backup', 'Power backup', 9), ('family_friendly', 'Family friendly', 10),
  ('live_music', 'Live music', 11), ('pool', 'Swimming pool', 12), ('reservations', 'Takes reservations', 13),
  ('delivery', 'Delivery', 14), ('security', 'Security on site', 15)
on conflict (slug) do nothing;
