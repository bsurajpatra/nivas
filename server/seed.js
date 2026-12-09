/**
 * Idempotent database seed script for the Nivas backend.
 * Connects to MongoDB Atlas strictly via env.mongoUri (no fallback URIs) and populates
 * initial flats, role accounts, amenities, bookings, tickets, visitor passes, dues, and notices.
 *
 * Dependencies: ./config/env.js, mongoose, bcryptjs, and domain Mongoose models.
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { env } from "./config/env.js";

import Flat from "./modules/auth/models/Flat.js";
import User from "./modules/auth/models/User.js";
import Amenity from "./modules/bookings/models/Amenity.js";
import Booking from "./modules/bookings/models/Booking.js";
import Ticket from "./modules/tickets/models/Ticket.js";
import VisitorPass from "./modules/visitors/models/VisitorPass.js";
import Due from "./modules/dues/models/Due.js";
import Notice from "./modules/notices/models/Notice.js";

const DEMO_PASSWORD = "Password123!";
const BCRYPT_SALT_ROUNDS = 10;

const FLATS_SEED = [
  { flatNumber: "A-101", ownerName: "Aarav Mehta", sqFt: 1250 },
  { flatNumber: "A-102", ownerName: "Priya Nair", sqFt: 1180 },
  { flatNumber: "A-201", ownerName: "Rohan Kulkarni", sqFt: 1320 },
  { flatNumber: "B-101", ownerName: "Sneha Iyer", sqFt: 1450 },
  { flatNumber: "B-202", ownerName: "Vikram Joshi", sqFt: 1450 },
  { flatNumber: "B-302", ownerName: "Ananya Deshmukh", sqFt: 1600 },
];

const AMENITIES_SEED = [
  {
    name: "Badminton Court",
    openHour: 6,
    closeHour: 22,
    slotDurationMins: 60,
    maxBookingsPerFlatPerWeek: 3,
  },
  {
    name: "Clubhouse Hall",
    openHour: 8,
    closeHour: 22,
    slotDurationMins: 120,
    maxBookingsPerFlatPerWeek: 1,
  },
  {
    name: "Swimming Pool",
    openHour: 6,
    closeHour: 20,
    slotDurationMins: 60,
    maxBookingsPerFlatPerWeek: 4,
  },
];

/**
 * Upserts a document using $setOnInsert so repeated `npm run seed` runs never
 * duplicate rows, trigger unique-index collisions, or overwrite live mutations.
 */
async function upsertOnce(Model, filter, doc) {
  return Model.findOneAndUpdate(
    filter,
    { $setOnInsert: doc },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function seedDatabase() {
  await mongoose.connect(env.mongoUri);
  console.log("Connected to MongoDB Atlas for seeding.");

  // 1. Seed Flats
  const flatMap = new Map();
  for (const flatData of FLATS_SEED) {
    const flatDoc = await upsertOnce(
      Flat,
      { flatNumber: flatData.flatNumber },
      flatData
    );
    flatMap.set(flatData.flatNumber, flatDoc);
  }

  const flatA101 = flatMap.get("A-101");
  const flatA102 = flatMap.get("A-102");
  const flatB101 = flatMap.get("B-101");

  // 2. Seed Demo Role Accounts
  // Hash explicitly here because findOneAndUpdate bypasses Mongoose pre('save') hooks.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_SALT_ROUNDS);

  const usersSeed = [
    {
      name: "Aarav Mehta",
      email: "resident@nivas.app",
      password: passwordHash,
      role: "resident",
      flatId: flatA101._id,
    },
    {
      name: "Kavita Sharma",
      email: "admin@nivas.app",
      password: passwordHash,
      role: "admin",
      flatId: null,
    },
    {
      name: "Suresh Patil",
      email: "tech@nivas.app",
      password: passwordHash,
      role: "technician",
      flatId: null,
    },
    {
      name: "Rajesh Singh",
      email: "guard@nivas.app",
      password: passwordHash,
      role: "guard",
      flatId: null,
    },
  ];

  const userMap = new Map();
  for (const userData of usersSeed) {
    const userDoc = await upsertOnce(
      User,
      { email: userData.email },
      userData
    );
    userMap.set(userData.email, userDoc);
  }

  const residentUser = userMap.get("resident@nivas.app");
  const adminUser = userMap.get("admin@nivas.app");
  const techUser = userMap.get("tech@nivas.app");

  // 3. Seed Amenities
  const amenityMap = new Map();
  for (const amenityData of AMENITIES_SEED) {
    const amenityDoc = await upsertOnce(
      Amenity,
      { name: amenityData.name },
      amenityData
    );
    amenityMap.set(amenityData.name, amenityDoc);
  }

  const badmintonCourt = amenityMap.get("Badminton Court");

  // 4. Seed Sample Booking for Flat A-101
  // Keyed on flatId + amenityId + startTime + status so re-seeding across dates stays idempotent.
  const todayIso = new Date().toISOString().slice(0, 10);
  const existingBooking = await Booking.findOne({
    flatId: flatA101._id,
    amenityId: badmintonCourt._id,
    startTime: "07:00",
    status: "confirmed",
  });
  if (!existingBooking) {
    await Booking.create({
      amenityId: badmintonCourt._id,
      flatId: flatA101._id,
      userId: residentUser._id,
      date: todayIso,
      startTime: "07:00",
      endTime: "08:00",
      status: "confirmed",
    });
  }

  // 5. Seed Maintenance Tickets across workflow stages: Open -> Assigned -> In Progress -> Resolved
  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 60 * 60 * 1000);

  const ticketsSeed = [
    {
      title: "Balcony drain blockage",
      category: "Plumbing",
      description: "Rainwater accumulates near the utility balcony outlet.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: null,
      status: "Open",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          at: hoursAgo(2),
        },
      ],
    },
    {
      title: "Corridor sensor light flickering",
      category: "Electrical",
      description: "Motion-activated LED outside A-101 flickers continuously.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "Assigned",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          at: hoursAgo(8),
        },
        {
          status: "Assigned",
          note: "Assigned to technician Suresh Patil",
          updatedBy: adminUser._id,
          at: hoursAgo(6),
        },
      ],
    },
    {
      title: "Kitchen sink mixer valve leak",
      category: "Plumbing",
      description: "Slow drip under the kitchen counter when hot water tap opens.",
      flatId: flatA102._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "In Progress",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised",
          updatedBy: residentUser._id,
          at: hoursAgo(24),
        },
        {
          status: "Assigned",
          note: "Assigned to technician",
          updatedBy: adminUser._id,
          at: hoursAgo(20),
        },
        {
          status: "In Progress",
          note: "Replacement cartridge inspection underway",
          updatedBy: techUser._id,
          at: hoursAgo(4),
        },
      ],
    },
    {
      title: "Main door intercom buzzer muffled",
      category: "Electrical",
      description: "Lobby intercom audio is faint inside A-101.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "Resolved",
      resolutionNote: "Replaced loose speaker terminal and tested lobby call.",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          at: hoursAgo(48),
        },
        {
          status: "Assigned",
          note: "Assigned to technician",
          updatedBy: adminUser._id,
          at: hoursAgo(44),
        },
        {
          status: "In Progress",
          note: "Opened intercom panel",
          updatedBy: techUser._id,
          at: hoursAgo(36),
        },
        {
          status: "Resolved",
          note: "Replaced loose speaker terminal and tested lobby call.",
          updatedBy: techUser._id,
          at: hoursAgo(30),
        },
      ],
    },
  ];

  for (const ticketData of ticketsSeed) {
    await upsertOnce(
      Ticket,
      { title: ticketData.title, flatId: ticketData.flatId },
      ticketData
    );
  }

  // 6. Seed Visitor Passes (Expected & Checked In)
  const visitorPassesSeed = [
    {
      flatId: flatA101._id,
      createdBy: residentUser._id,
      visitorName: "Rohan Verma",
      purpose: "Courier Delivery",
      passCode: "482910",
      validDate: todayIso,
      status: "Expected",
    },
    {
      flatId: flatA101._id,
      createdBy: residentUser._id,
      visitorName: "Neha Kapoor",
      purpose: "Family Guest",
      passCode: "739204",
      validDate: todayIso,
      status: "Checked In",
      checkedInAt: hoursAgo(1),
    },
  ];

  for (const passData of visitorPassesSeed) {
    await upsertOnce(
      VisitorPass,
      { passCode: passData.passCode },
      passData
    );
  }

  // 7. Seed Monthly Maintenance Dues (Pending & Paid)
  const duesSeed = [
    {
      flatId: flatA101._id,
      month: "2026-12",
      amount: 3500,
      status: "Pending",
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    {
      flatId: flatA101._id,
      month: "2026-11",
      amount: 3500,
      status: "Paid",
      dueDate: new Date("2026-11-15T00:00:00Z"),
      paidAt: new Date("2026-11-10T10:30:00Z"),
    },
    {
      flatId: flatB101._id,
      month: "2026-12",
      amount: 4200,
      status: "Pending",
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
  ];

  for (const dueData of duesSeed) {
    await upsertOnce(
      Due,
      { flatId: dueData.flatId, month: dueData.month },
      dueData
    );
  }

  // 8. Seed Society Notices (including one pinned notice)
  const noticesSeed = [
    {
      title: "Overhead Water Tank Cleaning Schedule",
      body: "Water supply will remain paused in Tower A & B on Sunday between 10:00 AM and 1:00 PM for quarterly tank sanitization.",
      category: "Maintenance",
      isPinned: true,
      createdBy: adminUser._id,
    },
    {
      title: "Winter Community Cultural Evening",
      body: "Join neighbors at the Clubhouse Hall this Saturday at 6:30 PM for tea and acoustic music.",
      category: "Event",
      isPinned: false,
      createdBy: adminUser._id,
    },
  ];

  for (const noticeData of noticesSeed) {
    await upsertOnce(Notice, { title: noticeData.title }, noticeData);
  }

  // 9. Print seeded counts & demo credentials summary
  const [
    flatCount,
    userCount,
    amenityCount,
    bookingCount,
    ticketCount,
    visitorCount,
    dueCount,
    noticeCount,
  ] = await Promise.all([
    Flat.countDocuments(),
    User.countDocuments(),
    Amenity.countDocuments(),
    Booking.countDocuments(),
    Ticket.countDocuments(),
    VisitorPass.countDocuments(),
    Due.countDocuments(),
    Notice.countDocuments(),
  ]);

  console.log("\n=== Nivas Seed Summary ===");
  console.log(
    `Counts -> Flats: ${flatCount}, Users: ${userCount}, Amenities: ${amenityCount}, Bookings: ${bookingCount}, Tickets: ${ticketCount}, VisitorPasses: ${visitorCount}, Dues: ${dueCount}, Notices: ${noticeCount}`
  );
  console.log("\nDemo Login Credentials (password for all: Password123!):");
  console.log("  Resident   : resident@nivas.app  (Flat A-101)");
  console.log("  Admin      : admin@nivas.app");
  console.log("  Technician : tech@nivas.app");
  console.log("  Guard      : guard@nivas.app");
  console.log("\nSample Visitor Gate Codes: 482910 (Expected), 739204 (Checked In)\n");
}

try {
  await seedDatabase();
} catch (err) {
  console.error("Seed failed:", err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
  console.log("MongoDB connection closed.");
}
