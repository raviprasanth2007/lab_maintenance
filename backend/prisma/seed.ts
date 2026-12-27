import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { RoleCode } from '@prisma/client';
import { prisma } from '../src/config/prisma';

/**
 * LabSphere Clean Baseline Seed
 * - Seeds ONLY essential structural records for a fresh deployment:
 *   1. The 4 institutional laboratories (AI&DS, CSE, Physics, Chemistry)
 *   2. The 5 login accounts (Central Admin + 4 Lab In-charges) when NODE_ENV != production
 *   3. Base equipment categories (empty catalog — add real equipment via the portal)
 *   4. Default system settings (INR currency, 18% default GST)
 * - ZERO dummy inventory, assets, budgets, vendors, requests, POs, or invoices.
 */

const LABORATORIES = [
  {
    code: 'AIDS',
    shortName: 'AI&DS Lab',
    name: 'Artificial Intelligence and Data Science Laboratory',
    labType: 'COMPUTING',
    building: 'Block A',
    roomNumber: 'A-301',
    capacity: 60,
    description: 'Artificial Intelligence, Machine Learning, and Data Science Laboratory.',
  },
  {
    code: 'CSE',
    shortName: 'CSE Lab',
    name: 'Computer Science and Engineering Laboratory',
    labType: 'COMPUTING',
    building: 'Block B',
    roomNumber: 'B-201',
    capacity: 70,
    description: 'Computer Science, Programming, and Systems Engineering Laboratory.',
  },
  {
    code: 'PHY',
    shortName: 'Physics Lab',
    name: 'Physics Laboratory',
    labType: 'PHYSICS',
    building: 'Science Block',
    roomNumber: 'S-101',
    capacity: 50,
    description: 'Physics measurement, optics, electronics, and mechanics laboratory.',
  },
  {
    code: 'CHEM',
    shortName: 'Chemistry Lab',
    name: 'Chemistry Laboratory',
    labType: 'CHEMISTRY',
    building: 'Science Block',
    roomNumber: 'S-201',
    capacity: 50,
    description: 'Chemistry glassware, reagents, and laboratory safety facility.',
  },
];

const CATEGORIES = [
  { code: 'COMP', name: 'Computing Hardware', labType: 'COMPUTING' },
  { code: 'NET', name: 'Networking & Cables', labType: 'COMPUTING' },
  { code: 'AV', name: 'Audio Visual & Accessories', labType: 'COMPUTING' },
  { code: 'MEAS', name: 'Measurement & Instruments', labType: 'PHYSICS' },
  { code: 'PHY_APP', name: 'Physics Apparatus', labType: 'PHYSICS' },
  { code: 'GLASS', name: 'Chemistry Glassware', labType: 'CHEMISTRY' },
  { code: 'CHEM_CONS', name: 'Laboratory Chemicals', labType: 'CHEMISTRY' },
  { code: 'SAFETY', name: 'Safety Equipment', labType: 'CHEMISTRY' },
];

async function main() {
  console.log('Seeding LabSphere clean baseline (no dummy data)...');

  // 1. Laboratories
  const labMap = new Map<string, string>();
  for (const l of LABORATORIES) {
    const rec = await prisma.laboratory.upsert({
      where: { code: l.code },
      update: { name: l.name, shortName: l.shortName },
      create: l,
    });
    labMap.set(l.code, rec.id);
  }

  // 2. Accounts (only when not production or explicitly enabled)
  const seedAccounts = process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO_USERS !== 'false';
  const defaultPassword = process.env.DEMO_ADMIN_PASSWORD || 'ChangeMe@2026!';
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  let adminId: string | undefined;
  if (seedAccounts) {
    const accounts: Array<{
      emp: string;
      email: string;
      name: string;
      desig: string;
      role: RoleCode;
      labCode?: string;
    }> = [
      { emp: 'EMP-001', email: 'admin@labsphere.edu.in', name: 'Central Admin', desig: 'Central Lab Administrator', role: RoleCode.ADMIN },
      { emp: 'EMP-002', email: 'aids.lab@labsphere.edu.in', name: 'AI&DS Lab In-charge', desig: 'Lab In-charge', role: RoleCode.LAB_INCHARGE, labCode: 'AIDS' },
      { emp: 'EMP-003', email: 'cse.lab@labsphere.edu.in', name: 'CSE Lab In-charge', desig: 'Lab In-charge', role: RoleCode.LAB_INCHARGE, labCode: 'CSE' },
      { emp: 'EMP-004', email: 'physics.lab@labsphere.edu.in', name: 'Physics Lab In-charge', desig: 'Lab In-charge', role: RoleCode.LAB_INCHARGE, labCode: 'PHY' },
      { emp: 'EMP-005', email: 'chemistry.lab@labsphere.edu.in', name: 'Chemistry Lab In-charge', desig: 'Lab In-charge', role: RoleCode.LAB_INCHARGE, labCode: 'CHEM' },
    ];

    for (const a of accounts) {
      const user = await prisma.user.upsert({
        where: { email: a.email },
        update: { role: a.role, laboratoryId: a.labCode ? labMap.get(a.labCode) : null },
        create: {
          employeeId: a.emp,
          email: a.email,
          fullName: a.name,
          designation: a.desig,
          role: a.role,
          laboratoryId: a.labCode ? labMap.get(a.labCode) : null,
          passwordHash,
          mustChangePassword: false,
        },
      });
      if (a.role === RoleCode.ADMIN) adminId = user.id;
    }
  }

  // 3. Base Equipment Categories (scoped by labType)
  for (const c of CATEGORIES) {
    await prisma.equipmentCategory.upsert({
      where: { code: c.code },
      update: { labType: c.labType },
      create: { ...c, approvalStatus: 'APPROVED', isActive: true },
    });
  }

  // 4. Default System Settings
  await prisma.systemSetting.upsert({
    where: { key: 'institution.currency' },
    update: {},
    create: { key: 'institution.currency', value: 'INR', category: 'FINANCE', description: 'Default institutional currency', updatedBy: adminId ?? null },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'finance.default_tax_rate' },
    update: {},
    create: { key: 'finance.default_tax_rate', value: '18.00', category: 'FINANCE', description: 'Default GST rate (%)', updatedBy: adminId ?? null },
  });

  console.log('Clean baseline seed complete! 4 laboratories, 5 accounts, 8 categories, 0 dummy records.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
