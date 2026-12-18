import dotenv from 'dotenv';
import { db } from '../src/db/index.ts';
import { users } from '../src/db/schema.ts';
import { hashPassword } from '../src/lib/security.ts';

dotenv.config();

async function main() {
  const name = process.argv[2] || process.env['ADMIN_NAME'];
  const email = process.argv[3] || `${(name || 'admin').toLowerCase().replace(/[^a-z0-9]+/g, '')}@thardstudio.com`;
  const password = process.argv[4] || process.env['ADMIN_PASSWORD'];

  if (!name || !password || password.length < 8) {
    console.error('Usage: npx tsx scripts/create-admin.ts <name> <email> <password(min 8 chars)>');
    process.exit(1);
  }

  const passwordHash = hashPassword(password);
  const [created] = await db
    .insert(users)
    .values({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: 'admin',
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        name: name.trim(),
        passwordHash,
        role: 'admin',
        updatedAt: new Date(),
      },
    })
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role });

  console.log('Admin account ready:', created);
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed to create admin user:', err);
  process.exit(1);
});
