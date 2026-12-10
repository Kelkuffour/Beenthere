#!/usr/bin/env node
/**
 * DEVELOPMENT SEED DATA — NOT REAL.
 *
 * Creates fictional places, accounts and contributions so the UI can be explored
 * locally. Everything is labelled:
 *   - accounts are named dev-seed-*  (emails @example.invalid)
 *   - every text begins with "[DEV SEED]"
 *   - every image is a generated placeholder stamped "DEV SEED"
 *   - place names are invented and end with "(dev seed)"
 *
 * Refuses to run when NODE_ENV=production or against a non-local database,
 * unless ALLOW_DEV_SEED=1 is set explicitly (e.g. for a throwaway staging DB).
 * Re-running removes the previous seed first.
 *
 * Images are written to local storage (.data/uploads). With STORAGE_DRIVER=supabase
 * they are uploaded to the "media" bucket using SUPABASE_SERVICE_ROLE_KEY.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import postgres from 'postgres';
import sharp from 'sharp';

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is required'); process.exit(1); }
const local = /@(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(url);
if ((process.env.NODE_ENV === 'production' || !local) && process.env.ALLOW_DEV_SEED !== '1') {
  console.error('Refusing to seed: not a local database (set ALLOW_DEV_SEED=1 to override for a throwaway database).');
  process.exit(1);
}

const driver = process.env.STORAGE_DRIVER ?? 'local';
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connection: { search_path: 'public, extensions' } });
const TAG = '[DEV SEED]';

// Deterministic pseudo-random numbers so the seed is reproducible.
let state = 20261210;
const rand = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rand() * a.length)];
const between = (lo, hi) => lo + rand() * (hi - lo);
const slugify = (t) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

const PALETTE = ['#8c5a3c', '#3f6b5c', '#b0431b', '#2f4b6e', '#7a6a2f', '#5c3f6b', '#a2683a', '#36605a'];

async function makeImage(label, sub, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
    <rect width="1600" height="1200" fill="${color}"/>
    <rect x="0" y="820" width="1600" height="380" fill="rgba(0,0,0,0.28)"/>
    <g fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="3">${Array.from({ length: 9 }, (_, i) => `<circle cx="${200 + i * 160}" cy="${380 + (i % 3) * 60}" r="${90 + (i % 4) * 30}"/>`).join('')}</g>
    <text x="80" y="140" font-family="sans-serif" font-size="56" font-weight="700" fill="#fff" letter-spacing="6">DEV SEED · PLACEHOLDER</text>
    <text x="80" y="960" font-family="serif" font-size="92" fill="#fff">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
    <text x="80" y="1060" font-family="sans-serif" font-size="48" fill="rgba(255,255,255,0.85)">${sub}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

let supabase = null;
async function store(key, data) {
  if (driver === 'supabase') {
    if (!supabase) {
      const { createClient } = await import('@supabase/supabase-js');
      supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    }
    const { error } = await supabase.storage.from('media').upload(key, data, { contentType: 'image/webp', upsert: true });
    if (error) throw error;
    return;
  }
  const path = join(resolve('.data/uploads'), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

async function upload(userId, label, sub) {
  const color = pick(PALETTE);
  const png = await makeImage(label, sub, color);
  const id = randomUUID();
  const key = `photos/${id.slice(0, 2)}/${id}`;
  let bytes = 0;
  for (const w of [480, 960, 1600]) {
    const webp = await sharp(png).resize({ width: w }).webp({ quality: 78 }).toBuffer();
    bytes += webp.byteLength;
    await store(`${key}/${w}.webp`, webp);
  }
  await sql`insert into media_uploads (id, user_id, storage_key, width, height, dominant_color, bytes, consumed_at)
            values (${id}, ${userId}, ${key}, 1600, 1200, ${color}, ${bytes}, now())`;
  return { id, key, color };
}

const PEOPLE = [
  ['dev_seed_ama', 'Ama (dev seed)', 'accra'], ['dev_seed_kofi', 'Kofi (dev seed)', 'accra'],
  ['dev_seed_efua', 'Efua (dev seed)', 'kumasi'], ['dev_seed_yaw', 'Yaw (dev seed)', 'kumasi'],
  ['dev_seed_akos', 'Akosua (dev seed)', 'accra'], ['dev_seed_kwame', 'Kwame (dev seed)', 'accra'],
];

// Invented places at plausible neighbourhood coordinates.
const PLACES = [
  ['Palm Courtyard Kitchen', 'restaurants', 'accra', 'Osu', 5.5560, -0.1820, 2],
  ['Blue Shutter Café', 'cafes', 'accra', 'Labone', 5.5640, -0.1700, 2],
  ['Harbourlight Rooftop', 'bars-lounges', 'accra', 'Airport City', 5.6050, -0.1760, 3],
  ['Gold Coast Waakye Corner', 'restaurants', 'accra', 'Adabraka', 5.5600, -0.2080, 1],
  ['Teshie Tide Beach Spot', 'beaches', 'accra', 'Teshie', 5.5780, -0.1030, 1],
  ['Cantonments Courts', 'recreation', 'accra', 'Cantonments', 5.5800, -0.1720, 2],
  ['Ridge Garden Park', 'parks', 'accra', 'Ridge', 5.5680, -0.1960, 1],
  ['East Legon Book & Bean', 'cafes', 'accra', 'East Legon', 5.6350, -0.1580, 2],
  ['Kente Loom Gallery', 'attractions', 'kumasi', 'Adum', 6.6930, -1.6240, 1],
  ['Garden City Grill', 'restaurants', 'kumasi', 'Ahodwo', 6.6720, -1.6200, 2],
  ['Asokwa Night Lounge', 'bars-lounges', 'kumasi', 'Asokwa', 6.6680, -1.6050, 2],
  ['Bantama Fufu House', 'restaurants', 'kumasi', 'Bantama', 6.7020, -1.6330, 1],
];

const REVIEW_LINES = [
  'Went on a weekday evening, it was calm and service was quick.',
  'Portions were generous and the pepper sauce had real heat.',
  'A bit hard to find — look for the painted wall by the gate.',
  'Busy on Saturday, we waited about twenty minutes for a table.',
  'Prices were fair for the area and they took mobile money.',
  'Nice spot to sit for a few hours, the Wi-Fi held up fine.',
];

async function main() {
  console.log('Removing previous dev seed…');
  const old = await sql`select id from profiles where username like 'dev_seed_%'`;
  if (old.length) {
    const ids = old.map((r) => r.id);
    await sql`delete from locations where created_by = any(${ids}::uuid[])`;
    await sql`delete from auth.users where id = any(${ids}::uuid[])`;
  }

  console.log('Creating accounts…');
  const cities = Object.fromEntries((await sql`select id, slug from cities`).map((c) => [c.slug, c.id]));
  const users = [];
  for (const [username, displayName, city] of PEOPLE) {
    const id = randomUUID();
    await sql`insert into auth.users (id, email, raw_user_meta_data)
              values (${id}, ${`${username}@example.invalid`}, ${sql.json({ username, display_name: displayName })})`;
    await sql`update profiles set bio = ${`${TAG} Fictional explorer used for local development.`}, home_city_id = ${cities[city]}, visits_public = true, onboarded = true where id = ${id}`;
    users.push({ id, username });
  }
  await sql`insert into user_roles (user_id, role) values (${users[0].id}, 'admin') on conflict do nothing`;

  const categories = Object.fromEntries((await sql`select id, slug from categories`).map((c) => [c.slug, c.id]));
  const dims = await sql`select c.slug as category, d.dimension from category_rating_dimensions d join categories c on c.id = d.category_id`;
  const facilities = (await sql`select slug from facilities`).map((f) => f.slug);

  console.log('Creating places, photos and reviews…');
  for (const [i, [baseName, cat, city, area, lat, lng, price]] of PLACES.entries()) {
    const name = `${baseName} (dev seed)`;
    const founder = users[i % users.length];
    const areaSlug = slugify(area);
    const [a] = await sql`insert into areas (city_id, name, slug) values (${cities[city]}, ${area}, ${areaSlug})
                          on conflict (city_id, slug) do update set name = areas.name returning id`;
    const slug = `${slugify(baseName)}-dev-seed`;
    const [loc] = await sql`
      insert into locations (slug, name, category_id, country_code, city_id, area_id, address, geog, description, price_level, created_by)
      values (${slug}, ${name}, ${categories[cat]}, 'GH', ${cities[city]}, ${a.id}, ${`${TAG} Fictional address`},
              st_setsrid(st_makepoint(${lng}, ${lat}), 4326)::geography,
              ${`${TAG} An invented place for local development. Not a real business.`}, ${price}, ${founder.id})
      returning id`;
    for (const f of facilities.filter(() => rand() < 0.35)) {
      await sql`insert into location_facilities (location_id, facility) values (${loc.id}, ${f}) on conflict do nothing`;
    }

    // Founding post
    const [fp] = await sql`insert into posts (location_id, user_id, kind, body, visit_date, is_founding, created_at)
      values (${loc.id}, ${founder.id}, 'photos', ${`${TAG} First visit — added this place.`}, ${daysAgo(60 + i)}, true, now() - ${`${60 + i} days`}::interval) returning id`;
    for (const [pos, pc] of ['exterior', 'interior'].entries()) {
      const up = await upload(founder.id, baseName, `${pc} · fictional`);
      await sql`insert into photos (id, post_id, location_id, user_id, storage_key, width, height, dominant_color, category, caption, position, created_at)
                values (${up.id}, ${fp.id}, ${loc.id}, ${founder.id}, ${up.key}, 1600, 1200, ${up.color}, ${pc}, ${`${TAG} ${pc}`}, ${pos}, now() - ${`${60 + i} days`}::interval)`;
    }

    // Reviews from other people
    const reviewers = users.filter((u) => u.id !== founder.id).slice(0, 2 + (i % 4));
    for (const [r, u] of reviewers.entries()) {
      const ago = Math.floor(between(2, 300));
      const rating = Math.max(1, Math.min(5, Math.round(between(2.6, 5.2))));
      const [p] = await sql`insert into posts (location_id, user_id, kind, body, visit_date, created_at)
        values (${loc.id}, ${u.id}, 'review', ${`${TAG} ${pick(REVIEW_LINES)} ${pick(REVIEW_LINES)}`}, ${daysAgo(ago)}, now() - ${`${ago} days`}::interval) returning id`;
      await sql`insert into reviews (post_id, rating, would_recommend, would_return) values (${p.id}, ${rating}, ${rating >= 4}, ${rating >= 3})`;
      for (const d of dims.filter((x) => x.category === cat)) {
        await sql`insert into review_ratings (post_id, dimension, score) values (${p.id}, ${d.dimension}, ${Math.max(1, Math.min(5, rating + Math.round(between(-1, 1))))})`;
      }
      if (['restaurants', 'cafes', 'bars-lounges'].includes(cat) || r % 2 === 0) {
        const party = 1 + Math.floor(between(0, 4));
        const per = [0, 45, 120, 280, 500][price] * between(0.7, 1.4);
        await sql`insert into spending_reports (post_id, location_id, user_id, amount, currency, party_size, visit_date)
                  values (${p.id}, ${loc.id}, ${u.id}, ${Math.round(per * party)}, 'GHS', ${party}, ${daysAgo(ago)})`;
      }
      if (r === 0) {
        const up = await upload(u.id, baseName, 'food · fictional');
        await sql`insert into photos (id, post_id, location_id, user_id, storage_key, width, height, dominant_color, category, position, created_at)
                  values (${up.id}, ${p.id}, ${loc.id}, ${u.id}, ${up.key}, 1600, 1200, ${up.color}, ${cat === 'restaurants' ? 'food' : 'other'}, 0, now() - ${`${ago} days`}::interval)`;
      }
      await sql`insert into saved_places (user_id, location_id) values (${u.id}, ${loc.id}) on conflict do nothing`;
    }
  }

  console.log('Collections and follows…');
  const [col] = await sql`insert into collections (user_id, title, description, is_public)
    values (${users[0].id}, 'Weekend in Osu (dev seed)', ${`${TAG} A fictional collection.`}, true) returning id`;
  await sql`insert into collection_items (collection_id, location_id)
            select ${col.id}, id from locations where slug like '%-dev-seed' and city_id = ${cities.accra} limit 5`;
  for (const u of users.slice(1)) await sql`insert into follows (follower_id, followee_id) values (${u.id}, ${users[0].id}) on conflict do nothing`;

  await sql`select public.bt_refresh_location_stats(id) from locations where slug like '%-dev-seed'`;
  const [n] = await sql`select count(*)::int as n from locations where slug like '%-dev-seed'`;
  console.log(`Done: ${n.n} fictional places. Seed admin account: dev_seed_ama (sign-in needs a local auth setup; see README).`);
}

main().then(() => sql.end()).catch(async (e) => { console.error(e); await sql.end(); process.exit(1); });
