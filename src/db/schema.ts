import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  phone: text('phone'),
  authProvider: text('auth_provider').notNull().default('google'), // 'google' | 'email' | 'phone'
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url'),
  role: text('role'), // 'driver' | 'transporter' | 'shipper' | null
  preferredLanguage: text('preferred_language').notNull().default('en'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const driverProfiles = pgTable('driver_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  licenseNumber: text('license_number').notNull(),
  licenseType: text('license_type').notNull(),
  experienceYears: integer('experience_years').notNull().default(1),
  vehicleNumber: text('vehicle_number').notNull(),
  homeCity: text('home_city').notNull(),
  emergencyContact: text('emergency_contact').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const transporterProfiles = pgTable('transporter_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  ownerName: text('owner_name').notNull(),
  companyName: text('company_name').notNull(),
  phone: text('phone').notNull(),
  fleetSize: integer('fleet_size').notNull().default(1),
  gstin: text('gstin').notNull(),
  permitNumber: text('permit_number').notNull(),
  operatingCorridor: text('operating_corridor').notNull(),
  baseCity: text('base_city').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shipperProfiles = pgTable('shipper_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  companyName: text('company_name').notNull(),
  phone: text('phone').notNull(),
  gstin: text('gstin').notNull().default(''),
  cargoCategory: text('cargo_category').notNull(),
  dispatchCity: text('dispatch_city').notNull(),
  membershipPlan: text('membership_plan'), // 'STANDARD' | 'PREMIUM' | 'GOLD' | null
  ridesRemaining: integer('rides_remaining').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one }) => ({
  driverProfile: one(driverProfiles, {
    fields: [users.id],
    references: [driverProfiles.userId],
  }),
  transporterProfile: one(transporterProfiles, {
    fields: [users.id],
    references: [transporterProfiles.userId],
  }),
  shipperProfile: one(shipperProfiles, {
    fields: [users.id],
    references: [shipperProfiles.userId],
  }),
}));
