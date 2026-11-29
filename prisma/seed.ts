import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import path from 'path';

const defaultDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${defaultDbPath}`;
}

export const DEMO_EVENT_ID = 'evt_bhubaneswar_2025';
export const DEMO_PIN = '1234';

export const DEMO_ZONES = [
  { id: 'zone_gate_a', name: 'Main Gate A', type: 'GATE', capacity: 1500, lat: 20.2981, lng: 85.8221, initCount: 480 },
  { id: 'zone_gate_b', name: 'Main Gate B', type: 'GATE', capacity: 1500, lat: 20.2943, lng: 85.8225, initCount: 510 },
  { id: 'zone_stage', name: 'Main Stage', type: 'STAGE', capacity: 6000, lat: 20.2962, lng: 85.8254, initCount: 2100 },
  { id: 'zone_food', name: 'Food Court', type: 'FOOD', capacity: 800, lat: 20.2975, lng: 85.8266, initCount: 290 },
  { id: 'zone_medical', name: 'Medical Tent', type: 'MEDICAL', capacity: 60, lat: 20.2949, lng: 85.8262, initCount: 12 },
  { id: 'zone_parking', name: 'Parking P1', type: 'PARKING', capacity: 400, lat: 20.2932, lng: 85.8205, initCount: 155 },
  { id: 'zone_vip', name: 'VIP Enclosure', type: 'VIP', capacity: 300, lat: 20.2968, lng: 85.8245, initCount: 84 },
] as const;

export const DEMO_USERS = [
  { id: 'usr_director', name: 'Dr. Pradeep Mohanty', phone: '+919861000001', role: 'EVENT_DIRECTOR', zoneId: null },
  { id: 'usr_operator', name: 'Ananya Dash', phone: '+919861000002', role: 'COMMAND_OPERATOR', zoneId: null },
  { id: 'usr_zl_gate_a', name: 'Rajesh Panda', phone: '+919861000003', role: 'ZONE_LEAD', zoneId: 'zone_gate_a' },
  { id: 'usr_zl_gate_b', name: 'Sunita Swain', phone: '+919861000004', role: 'ZONE_LEAD', zoneId: 'zone_gate_b' },
  { id: 'usr_zl_stage', name: 'Bikram Nayak', phone: '+919861000005', role: 'ZONE_LEAD', zoneId: 'zone_stage' },
  { id: 'usr_zl_food', name: 'Meera Sahoo', phone: '+919861000006', role: 'ZONE_LEAD', zoneId: 'zone_food' },
  { id: 'usr_sec_1', name: 'Deepak Jena', phone: '+919861000007', role: 'SECURITY', zoneId: 'zone_gate_b' },
  { id: 'usr_sec_2', name: 'Manoj Behera', phone: '+919861000008', role: 'SECURITY', zoneId: 'zone_stage' },
  { id: 'usr_med_1', name: 'Dr. Swati Mishra', phone: '+919861000009', role: 'MEDICAL', zoneId: null },
  { id: 'usr_vendor_1', name: 'Ramesh Tripathy', phone: '+919861000010', role: 'VENDOR_COORD', zoneId: 'zone_food' },
  { id: 'usr_vol_1', name: 'Priya Patra', phone: '+919861000011', role: 'VOLUNTEER', zoneId: 'zone_gate_a' },
  { id: 'usr_vol_2', name: 'Subham Rout', phone: '+919861000012', role: 'VOLUNTEER', zoneId: 'zone_food' },
  { id: 'usr_vol_3', name: 'Kavita Biswal', phone: '+919861000013', role: 'VOLUNTEER', zoneId: 'zone_vip' },
  { id: 'usr_auditor', name: 'Ashok Rath', phone: '+919861000014', role: 'AUDITOR', zoneId: null },
] as const;

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const existing = await prisma.event.findUnique({ where: { id: DEMO_EVENT_ID } });
  if (existing) {
    return;
  }

  const now = new Date();
  const startsAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const endsAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const pinHash = await bcrypt.hash(DEMO_PIN, 10);

  await prisma.event.create({
    data: {
      id: DEMO_EVENT_ID,
      name: 'Bhubaneswar Cultural Festival 2025 (Demo)',
      type: 'CULTURAL_FESTIVAL',
      venue: 'Kalinga Cultural Grounds, Bhubaneswar, Odisha',
      startsAt,
      endsAt,
      status: 'LIVE',
      expectedAttendance: 12000,
    },
  });

  for (const z of DEMO_ZONES) {
    await prisma.zone.create({
      data: {
        id: z.id,
        eventId: DEMO_EVENT_ID,
        name: z.name,
        type: z.type,
        capacity: z.capacity,
        lat: z.lat,
        lng: z.lng,
        currentBand: 'NORMAL',
        lastReadingAt: now,
      },
    });
  }

  for (const u of DEMO_USERS) {
    await prisma.user.upsert({
      where: { phone: u.phone },
      update: { name: u.name, pinHash, failedLogins: 0, lockedUntil: null },
      create: {
        id: u.id,
        name: u.name,
        phone: u.phone,
        pinHash,
      },
    });

    await prisma.staffAssignment.create({
      data: {
        eventId: DEMO_EVENT_ID,
        userId: u.id,
        role: u.role,
        zoneId: u.zoneId,
        onDuty: true,
      },
    });
  }

  // Initial green crowd readings (all zones NORMAL < 80%)
  for (const z of DEMO_ZONES) {
    const prevTime = new Date(now.getTime() - 4 * 60 * 1000);
    await prisma.crowdReading.createMany({
      data: [
        {
          zoneId: z.id,
          count: Math.max(0, Math.round(z.initCount * 0.9)),
          source: 'MANUAL',
          suspect: false,
          recordedAt: prevTime,
          recordedBy: 'usr_operator',
        },
        {
          zoneId: z.id,
          count: z.initCount,
          source: 'MANUAL',
          suspect: false,
          recordedAt: now,
          recordedBy: 'usr_operator',
        },
      ],
    });
  }

  // 25 tasks across SETUP and OPERATIONS phases, including exactly 2 overdue tasks
  const overdue1 = new Date(now.getTime() - 25 * 60 * 1000);
  const overdue2 = new Date(now.getTime() - 12 * 60 * 1000);
  const futureShort = new Date(now.getTime() + 45 * 60 * 1000);
  const futureMed = new Date(now.getTime() + 90 * 60 * 1000);
  const futureLong = new Date(now.getTime() + 180 * 60 * 1000);

  const tasksData: Array<{
    zoneId: string | null;
    phase: string;
    title: string;
    description: string;
    dueAt: Date | null;
    status: string;
    assigneeId: string | null;
    completedAt?: Date;
    completedBy?: string;
  }> = [
    // SETUP (13 tasks — 9 DONE, 2 IN_PROGRESS, 1 TODO, 1 OVERDUE)
    { zoneId: 'zone_gate_a', phase: 'SETUP', title: 'Inspect barricades and queue lanes at Main Gate A', description: 'Verify steel barriers and emergency egress clearance.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_gate_a', completedAt: startsAt, completedBy: 'usr_zl_gate_a' },
    { zoneId: 'zone_gate_b', phase: 'SETUP', title: 'Deploy metal detectors and frisking booths at Gate B', description: 'Confirm power backup and 4 active scanning lanes.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_gate_b', completedAt: startsAt, completedBy: 'usr_zl_gate_b' },
    { zoneId: 'zone_stage', phase: 'SETUP', title: 'Complete main stage structural & audio safety sign-off', description: 'Sound check and stage truss certification complete.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_stage', completedAt: startsAt, completedBy: 'usr_zl_stage' },
    { zoneId: 'zone_medical', phase: 'SETUP', title: 'Stock trauma kits, stretchers, and ORS hydration station', description: 'Confirm ambulance ingress corridor is clear.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_med_1', completedAt: startsAt, completedBy: 'usr_med_1' },
    { zoneId: 'zone_food', phase: 'SETUP', title: 'Verify LPG cylinder valves and fire extinguishers in Food Court', description: 'Check ABC dry-chemical extinguishers at every stall.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_vendor_1', completedAt: startsAt, completedBy: 'usr_vendor_1' },
    { zoneId: 'zone_parking', phase: 'SETUP', title: 'Mark VIP and emergency vehicle lane dividers in Parking P1', description: 'Reflective cones and marshals deployed.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_sec_1', completedAt: startsAt, completedBy: 'usr_sec_1' },
    { zoneId: 'zone_vip', phase: 'SETUP', title: 'Arrange seating cards and hospitality desk in VIP Enclosure', description: 'Verify protocol briefing with VIP volunteers.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_vol_3', completedAt: startsAt, completedBy: 'usr_vol_3' },
    { zoneId: null, phase: 'SETUP', title: 'Test walkie-talkie radio channels across all 7 zones', description: 'Confirm Channel 1 Command and Channel 2 Security clarity.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_operator', completedAt: startsAt, completedBy: 'usr_operator' },
    { zoneId: 'zone_stage', phase: 'SETUP', title: 'Position diesel generator backup for Main Stage lighting', description: 'Fuel level at 100% and ATS tested.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_sec_2', completedAt: startsAt, completedBy: 'usr_sec_2' },
    { zoneId: 'zone_gate_a', phase: 'SETUP', title: 'Mount directional exit signage along Gate A corridor', description: 'Ensure illuminated exit arrows are visible from 30m.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_vol_1' },
    { zoneId: 'zone_food', phase: 'SETUP', title: 'Connect potable drinking water tankers at Food Court north', description: 'Inspect tap manifolds and drainage mats.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_vol_2' },
    { zoneId: 'zone_parking', phase: 'SETUP', title: 'Install floodlight mast #3 at Parking P1 east exit', description: 'Waiting on electrician confirmation before dusk.', dueAt: futureMed, status: 'BLOCKED', assigneeId: 'usr_sec_1' },
    { zoneId: 'zone_gate_b', phase: 'SETUP', title: 'Confirm secondary overflow chute fencing at Main Gate B', description: 'Required before evening cultural procession peak.', dueAt: overdue1, status: 'TODO', assigneeId: 'usr_zl_gate_b' }, // OVERDUE #1

    // OPERATIONS (12 tasks — 2 DONE, 4 IN_PROGRESS, 4 TODO, 1 BLOCKED, 1 OVERDUE)
    { zoneId: 'zone_gate_a', phase: 'OPERATIONS', title: 'Log 15-minute crowd headcount at Main Gate A', description: 'Submit count via Field App crowd counter.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_zl_gate_a' },
    { zoneId: 'zone_gate_b', phase: 'OPERATIONS', title: 'Monitor entry flow rate at Main Gate B turnstiles', description: 'Open lane 5 & 6 immediately if occupancy exceeds 80%.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_sec_1' },
    { zoneId: 'zone_stage', phase: 'OPERATIONS', title: 'Maintain 3-meter press and security buffer before Main Stage', description: 'Coordinate with stage security marshals.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_sec_2' },
    { zoneId: 'zone_medical', phase: 'OPERATIONS', title: 'Hourly readiness check of first-aid and hydration stock', description: 'Record any heat exhaustion walk-ins.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_med_1' },
    { zoneId: 'zone_food', phase: 'OPERATIONS', title: 'Inspect waste bin clearance cycle across Food Court', description: 'Prevent queue bottlenecks around stall exits.', dueAt: overdue2, status: 'IN_PROGRESS', assigneeId: 'usr_zl_food' }, // OVERDUE #2
    { zoneId: 'zone_vip', phase: 'OPERATIONS', title: 'Escort visiting dignitaries from Gate A to VIP Enclosure', description: 'Coordinate arrival timing with Command Operator.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_vol_3' },
    { zoneId: 'zone_gate_a', phase: 'OPERATIONS', title: 'Staff Lost & Found help desk near Main Gate A', description: 'Log any lost-person report immediately in Field App.', dueAt: futureMed, status: 'DONE', assigneeId: 'usr_vol_1', completedAt: now, completedBy: 'usr_vol_1' },
    { zoneId: 'zone_stage', phase: 'OPERATIONS', title: 'Coordinate Odissi ensemble backstage transition', description: 'Verify stage wings remain clear of spectators.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_zl_stage' },
    { zoneId: null, phase: 'OPERATIONS', title: 'Mid-event shift handover briefing with all Zone Leads', description: 'Review crowd trends and open incidents.', dueAt: futureLong, status: 'TODO', assigneeId: 'usr_operator' },
    { zoneId: 'zone_parking', phase: 'OPERATIONS', title: 'Guide shuttle buses into Parking P1 south bay', description: 'Keep ambulance exit gate unobstructed.', dueAt: futureMed, status: 'IN_PROGRESS', assigneeId: 'usr_sec_1' },
    { zoneId: 'zone_food', phase: 'OPERATIONS', title: 'Audit vendor hygiene and stall power load balance', description: 'Check circuit breaker temperature on panel B.', dueAt: futureLong, status: 'BLOCKED', assigneeId: 'usr_vendor_1' },
    { zoneId: null, phase: 'OPERATIONS', title: 'Broadcast public announcement for evening main performance', description: 'Send operational notice to all zone teams.', dueAt: futureShort, status: 'DONE', assigneeId: 'usr_director', completedAt: now, completedBy: 'usr_director' },
  ];

  for (const t of tasksData) {
    await prisma.task.create({
      data: {
        eventId: DEMO_EVENT_ID,
        zoneId: t.zoneId,
        phase: t.phase,
        title: t.title,
        description: t.description,
        dueAt: t.dueAt,
        status: t.status,
        assigneeId: t.assigneeId,
        completedAt: t.completedAt ?? null,
        completedBy: t.completedBy ?? null,
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      eventId: DEMO_EVENT_ID,
      actorId: 'usr_director',
      action: 'event.seeded',
      entity: 'Event',
      entityId: DEMO_EVENT_ID,
      before: null,
      after: JSON.stringify({
        name: 'Bhubaneswar Cultural Festival 2025 (Demo)',
        zones: DEMO_ZONES.length,
        users: DEMO_USERS.length,
        tasks: tasksData.length,
      }),
    },
  });
}

// Execute when run directly via `tsx prisma/seed.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('seed.ts');

if (isDirectRun) {
  const client = new PrismaClient();
  seedDatabase(client)
    .then(async () => {
      console.log('Seeded Bhubaneswar Cultural Festival 2025 (Demo) successfully.');
      await client.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await client.$disconnect();
      process.exit(1);
    });
}
