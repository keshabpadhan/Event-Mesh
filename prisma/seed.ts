import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import path from 'path';

const defaultDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${defaultDbPath}`;
}

export const DEMO_EVENT_ID = 'evt_bhubaneswar_2025';
export const SOA_FEST_EVENT_ID = 'evt_soa_iter_fest_2025';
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

export const SOA_FEST_ZONES = [
  { id: 'zone_soa_gate', name: 'ITER Main Gate', type: 'GATE', capacity: 1200, lat: 20.2508, lng: 85.7995, initCount: 420 },
  { id: 'zone_soa_concert', name: 'Amphitheatre Concert Arena', type: 'STAGE', capacity: 4000, lat: 20.2496, lng: 85.8009, initCount: 1850 },
  { id: 'zone_soa_auditorium', name: 'Bansuri Guru Auditorium', type: 'STAGE', capacity: 1000, lat: 20.2490, lng: 85.8016, initCount: 460 },
  { id: 'zone_soa_tech', name: 'Robotics & Tech Expo Pavilion', type: 'GENERAL', capacity: 900, lat: 20.2502, lng: 85.8014, initCount: 340 },
  { id: 'zone_soa_food', name: 'Campus Food & Stall Street', type: 'FOOD', capacity: 700, lat: 20.2487, lng: 85.8001, initCount: 295 },
  { id: 'zone_soa_medical', name: 'SUM First-Aid & Medical Bay', type: 'MEDICAL', capacity: 50, lat: 20.2493, lng: 85.7996, initCount: 8 },
  { id: 'zone_soa_parking', name: 'ITER South Parking & Shuttle Bay', type: 'PARKING', capacity: 500, lat: 20.2479, lng: 85.8005, initCount: 190 },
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
  { id: 'usr_vol_keshab', name: 'Keshab Padhan', phone: '+919861000015', role: 'VOLUNTEER', zoneId: 'zone_soa_concert' },
] as const;

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const now = new Date();
  const startsAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const endsAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const pinHash = await bcrypt.hash(DEMO_PIN, 10);

  const existing = await prisma.event.findUnique({ where: { id: DEMO_EVENT_ID } });
  if (!existing) {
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
      if (u.id === 'usr_vol_keshab') continue;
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
          users: DEMO_USERS.length - 1,
          tasks: tasksData.length,
        }),
      },
    });
  }

  // Event 2: SOA ITER College Tech & Cultural Fest + Concert (Bhubaneswar)
  const existingSoaFest = await prisma.event.findUnique({ where: { id: SOA_FEST_EVENT_ID } });
  if (!existingSoaFest) {
    const festStart = new Date(now.getTime() - 60 * 60 * 1000);
    const festEnd = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const festOverdue = new Date(now.getTime() - 18 * 60 * 1000);
    const festSoon = new Date(now.getTime() + 35 * 60 * 1000);
    const festMid = new Date(now.getTime() + 90 * 60 * 1000);

    await prisma.event.create({
      data: {
        id: SOA_FEST_EVENT_ID,
        name: 'SOA ITER Tech & Cultural Fest 2025',
        type: 'CULTURAL_FESTIVAL',
        venue: 'SOA ITER Campus, Khandagiri, Bhubaneswar, Odisha',
        startsAt: festStart,
        endsAt: festEnd,
        status: 'LIVE',
        expectedAttendance: 8500,
      },
    });

    for (const z of SOA_FEST_ZONES) {
      await prisma.zone.create({
        data: {
          id: z.id,
          eventId: SOA_FEST_EVENT_ID,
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

    const soaStaff: Array<{
      id: string;
      name: string;
      phone: string;
      role: string;
      zoneId: string | null;
    }> = [
      { id: 'usr_director', name: 'Dr. Pradeep Mohanty', phone: '+919861000001', role: 'EVENT_DIRECTOR', zoneId: null },
      { id: 'usr_operator', name: 'Ananya Dash', phone: '+919861000002', role: 'COMMAND_OPERATOR', zoneId: null },
      { id: 'usr_zl_stage', name: 'Bikram Nayak', phone: '+919861000005', role: 'ZONE_LEAD', zoneId: 'zone_soa_concert' },
      { id: 'usr_sec_2', name: 'Manoj Behera', phone: '+919861000008', role: 'SECURITY', zoneId: 'zone_soa_concert' },
      { id: 'usr_med_1', name: 'Dr. Swati Mishra', phone: '+919861000009', role: 'MEDICAL', zoneId: 'zone_soa_medical' },
      { id: 'usr_vendor_1', name: 'Ramesh Tripathy', phone: '+919861000010', role: 'VENDOR_COORD', zoneId: 'zone_soa_food' },
      { id: 'usr_auditor', name: 'Ashok Rath', phone: '+919861000014', role: 'AUDITOR', zoneId: null },
      { id: 'usr_vol_keshab', name: 'Keshab Padhan', phone: '+919861000015', role: 'VOLUNTEER', zoneId: 'zone_soa_concert' },
    ];

    for (const u of soaStaff) {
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
          eventId: SOA_FEST_EVENT_ID,
          userId: u.id,
          role: u.role,
          zoneId: u.zoneId,
          onDuty: true,
        },
      });
    }

    for (const z of SOA_FEST_ZONES) {
      const prevTime = new Date(now.getTime() - 4 * 60 * 1000);
      await prisma.crowdReading.createMany({
        data: [
          {
            zoneId: z.id,
            count: Math.max(0, Math.round(z.initCount * 0.88)),
            source: 'MANUAL',
            suspect: false,
            recordedAt: prevTime,
            recordedBy: 'usr_vol_keshab',
          },
          {
            zoneId: z.id,
            count: z.initCount,
            source: 'MANUAL',
            suspect: false,
            recordedAt: now,
            recordedBy: 'usr_vol_keshab',
          },
        ],
      });
    }

    const soaTasks = [
      { zoneId: 'zone_soa_gate', phase: 'SETUP', title: 'Verify student ID & fest pass QR scanners at ITER Main Gate', description: 'Confirm 4 entry lanes active for evening concert rush.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_operator', completedAt: festStart, completedBy: 'usr_operator' },
      { zoneId: 'zone_soa_concert', phase: 'SETUP', title: 'Complete headliner concert line-array soundcheck & truss check', description: 'Verify stage monitor mix and 4m front-of-house barricade.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_zl_stage', completedAt: festStart, completedBy: 'usr_zl_stage' },
      { zoneId: 'zone_soa_tech', phase: 'SETUP', title: 'Power & fire-safety clearance for Robotics & Hackathon booths', description: 'Inspect surge protectors across 32 student project stalls.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_vendor_1', completedAt: festStart, completedBy: 'usr_vendor_1' },
      { zoneId: 'zone_soa_medical', phase: 'SETUP', title: 'Stage SUM Hospital ambulance & ORS hydration bay', description: 'Keep emergency exit lane clear near academic block.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_med_1', completedAt: festStart, completedBy: 'usr_med_1' },
      { zoneId: 'zone_soa_concert', phase: 'OPERATIONS', title: 'Manage concert pit wristband verification & crowd flow', description: 'Guide student pass holders into east & west arena aisles.', dueAt: festSoon, status: 'IN_PROGRESS', assigneeId: 'usr_vol_keshab' },
      { zoneId: 'zone_soa_concert', phase: 'OPERATIONS', title: 'Log 15-minute Amphitheatre Concert Arena headcounts', description: 'Watch for >80% occupancy surge ahead of DJ & band set.', dueAt: festSoon, status: 'IN_PROGRESS', assigneeId: 'usr_vol_keshab' },
      { zoneId: 'zone_soa_auditorium', phase: 'OPERATIONS', title: 'Coordinate Battle of Bands & cultural dance backstage queue', description: 'Keep auditorium wing corridors clear between performances.', dueAt: festMid, status: 'TODO', assigneeId: 'usr_zl_stage' },
      { zoneId: 'zone_soa_food', phase: 'OPERATIONS', title: 'Monitor food stall queues and LPG safety during dinner break', description: 'Deploy extra waste bins near south food stalls.', dueAt: festOverdue, status: 'IN_PROGRESS', assigneeId: 'usr_vendor_1' },
      { zoneId: 'zone_soa_parking', phase: 'OPERATIONS', title: 'Direct college shuttle buses & guest parking at South Bay', description: 'Keep ambulance ingress unobstructed.', dueAt: festMid, status: 'TODO', assigneeId: 'usr_sec_2' },
    ];

    for (const t of soaTasks) {
      await prisma.task.create({
        data: {
          eventId: SOA_FEST_EVENT_ID,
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

    const ackDueSoon = new Date(now.getTime() + 10 * 60 * 1000);
    const resolveDueMid = new Date(now.getTime() + 40 * 60 * 1000);

    await prisma.incident.create({
      data: {
        id: 'inc_soa_concert_queue',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_concert',
        type: 'CROWD_SURGE',
        severity: 'SEV2',
        status: 'ACKNOWLEDGED',
        title: 'Heavy student queue buildup at Amphitheatre West Entry',
        description: 'Pre-concert crowd gathering rapidly near West Gate; opening secondary wristband lane.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_vol_keshab',
        assigneeId: 'usr_sec_2',
        ackDueAt: ackDueSoon,
        resolveDueAt: resolveDueMid,
        ackedAt: new Date(now.getTime() - 5 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_vol_keshab',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported queue congestion at Amphitheatre West Entry prior to concert headliner.' }),
            },
            {
              actorId: 'usr_sec_2',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Deployed 2 additional security marshals and opened overflow lane.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_soa_medical_hydration',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_food',
        type: 'MEDICAL',
        severity: 'SEV3',
        status: 'OPEN',
        title: 'Mild dehydration reported near Campus Food Street',
        description: 'Participant feeling dizzy after robotics demo; escorted toward SUM Medical Bay.',
        assignedTeam: 'MEDICAL',
        reporterId: 'usr_vol_keshab',
        assigneeId: 'usr_med_1',
        ackDueAt: ackDueSoon,
        resolveDueAt: resolveDueMid,
        events: {
          create: [
            {
              actorId: 'usr_vol_keshab',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Requested first-aid hydration support at Campus Food Street.' }),
            },
          ],
        },
      },
    });

    await prisma.broadcast.createMany({
      data: [
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_director',
          audience: 'ALL',
          message: 'SOA ITER Fest Operations LIVE: Headliner concert gates open at 18:30 IST. All volunteers report zone headcounts every 15 mins.',
        },
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_operator',
          audience: 'ROLE:VOLUNTEER',
          message: 'Keshab & Concert Arena volunteers: keep West Entry overflow lane open and direct VIP pass holders to South Ramp.',
        },
      ],
    });

    await prisma.auditLog.create({
      data: {
        eventId: SOA_FEST_EVENT_ID,
        actorId: 'usr_director',
        action: 'event.seeded',
        entity: 'Event',
        entityId: SOA_FEST_EVENT_ID,
        before: null,
        after: JSON.stringify({
          name: 'SOA ITER Tech & Cultural Fest 2025',
          zones: SOA_FEST_ZONES.length,
          staff: soaStaff.length,
          tasks: soaTasks.length,
        }),
      },
    });
  }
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
