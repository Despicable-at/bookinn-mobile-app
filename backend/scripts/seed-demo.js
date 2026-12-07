const dotenv = require('dotenv');
dotenv.config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
  try {
    const passwordHash = await bcrypt.hash('BookInn-Demo-ChangeMe-2026!', 12);
    const host = (await pool.query(
      `INSERT INTO users (full_name,email,phone,password_hash,role,account_state,email_verified_at,host_approved_at)
       VALUES ('Demo Host','host@bookinn.demo','0240000000',$1,'host','active',now(),now())
       ON CONFLICT (email_normalized) DO UPDATE SET password_hash=EXCLUDED.password_hash, role='host',account_state='active',email_verified_at=COALESCE(users.email_verified_at,now()),host_approved_at=COALESCE(users.host_approved_at,now())
       WHERE users.role <> 'admin'
       RETURNING id`, [passwordHash],
    )).rows[0];
    if (!host) throw new Error('The demo host email is already reserved by an administrator. Choose a different demo host email in backend/scripts/seed-demo.js.');
    await pool.query(
      `INSERT INTO users (full_name,email,password_hash,role,account_state,email_verified_at)
       VALUES ('Demo Guest','guest@bookinn.demo',$1,'guest','active',now())
       ON CONFLICT (email_normalized) DO UPDATE SET password_hash=EXCLUDED.password_hash
       WHERE users.role = 'guest'`, [passwordHash],
    );
    const existing = await pool.query('SELECT id FROM properties WHERE host_id = $1 AND name = $2', [host.id, 'BookInn Demo Apartment']);
    if (!existing.rowCount) {
      const property = (await pool.query(
        `INSERT INTO properties (host_id,name,property_type,description,address,area,city,region,country_code,status)
         VALUES ($1,'BookInn Demo Apartment','apartment','A sample listing for testing the BookInn booking flow.','No. 1 Demo Street','Kumasi','Kumasi','Ashanti','GH','published') RETURNING id`, [host.id],
      )).rows[0];
      await pool.query('INSERT INTO property_images (property_id,image_url,is_cover) VALUES ($1,$2,true)', [property.id, 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200']);
      await pool.query('INSERT INTO property_amenities (property_id,amenity) VALUES ($1,$2),($1,$3),($1,$4)', [property.id, 'Wi-Fi', 'Security', 'Parking']);
      const room = (await pool.query(
        `INSERT INTO room_types (property_id,name,description,capacity,price,price_period,available_units,unit_label)
         VALUES ($1,'Deluxe Apartment','Entire apartment with a living area and kitchenette.',2,850,'night',3,'apartment') RETURNING id`, [property.id],
      )).rows[0];
      await pool.query('INSERT INTO room_type_images (room_type_id,image_url,sort_order) VALUES ($1,$2,0)', [room.id, 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200']);
      await pool.query('INSERT INTO room_type_amenities (room_type_id,amenity) VALUES ($1,$2),($1,$3),($1,$4)', [room.id, 'Air conditioning', 'Kitchen', 'Wi-Fi']);
    }
    console.log('Demo records are ready.');
    console.log('Demo host: host@bookinn.demo / BookInn-Demo-ChangeMe-2026!');
    console.log('Demo guest: guest@bookinn.demo / BookInn-Demo-ChangeMe-2026!');
    console.log('Change these passwords before sharing this environment.');
  } finally { await pool.end(); }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
