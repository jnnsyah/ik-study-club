import {
	pgTable,
	serial,
	text,
	integer,
	boolean,
	timestamp,
	pgEnum,
	uniqueIndex
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['member', 'admin']);
export const meetingModeEnum = pgEnum('meeting_mode', ['online', 'offline']);
export const meetingStatusEnum = pgEnum('meeting_status', ['upcoming', 'active', 'completed']);
export const taskStatusEnum = pgEnum('task_status', ['pending', 'on_progress', 'completed']);
export const attendanceMethodEnum = pgEnum('attendance_method', ['qr', 'manual', 'admin_override']);

export const users = pgTable('users', {
	id: serial('id').primaryKey(),
	nim: text('nim').notNull().unique(),
	email: text('email').unique(),
	fullName: text('full_name').notNull(),
	prodi: text('prodi').notNull(),
	passwordHash: text('password_hash').notNull(),
	role: userRoleEnum('role').default('member').notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const sessions = pgTable('sessions', {
	id: text('id').primaryKey(),
	userId: integer('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
});

export const meetings = pgTable('meetings', {
	id: serial('id').primaryKey(),
	meetingNumber: integer('meeting_number').notNull().unique(),
	title: text('title').notNull(),
	description: text('description'),
	scheduleText: text('schedule_text').notNull(),
	mode: meetingModeEnum('mode').default('offline').notNull(),
	locationOrLink: text('location_or_link').notNull(),
	pdfFileName: text('pdf_file_name'),
	pdfStoragePath: text('pdf_storage_path'),
	pdfTotalPages: integer('pdf_total_pages').default(1),
	status: meetingStatusEnum('status').default('upcoming').notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const attendanceSessions = pgTable('attendance_sessions', {
	id: serial('id').primaryKey(),
	meetingId: integer('meeting_id')
		.notNull()
		.unique()
		.references(() => meetings.id, { onDelete: 'cascade' }),
	isOpen: boolean('is_open').default(false).notNull(),
	manualCode: text('manual_code').notNull(),
	qrSecret: text('qr_secret').notNull(),
	openedAt: timestamp('opened_at', { withTimezone: true }),
	closedAt: timestamp('closed_at', { withTimezone: true })
});

export const attendances = pgTable(
	'attendances',
	{
		id: serial('id').primaryKey(),
		attendanceSessionId: integer('attendance_session_id')
			.notNull()
			.references(() => attendanceSessions.id, { onDelete: 'cascade' }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		method: attendanceMethodEnum('method').notNull(),
		isExcused: boolean('is_excused').default(false).notNull(),
		reason: text('reason'),
		checkedInAt: timestamp('checked_in_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [uniqueIndex('attendances_session_user_idx').on(table.attendanceSessionId, table.userId)]
);

export const tasks = pgTable('tasks', {
	id: serial('id').primaryKey(),
	meetingId: integer('meeting_id')
		.notNull()
		.references(() => meetings.id, { onDelete: 'cascade' }),
	orderIndex: integer('order_index').notNull(),
	title: text('title').notNull(),
	requiresUrl: boolean('requires_url').default(false).notNull(),
	urlPlaceholder: text('url_placeholder')
});

export const taskSubmissions = pgTable(
	'task_submissions',
	{
		id: serial('id').primaryKey(),
		taskId: integer('task_id')
			.notNull()
			.references(() => tasks.id, { onDelete: 'cascade' }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		status: taskStatusEnum('status').default('pending').notNull(),
		submissionUrl: text('submission_url'),
		isApproved: boolean('is_approved').default(false).notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [uniqueIndex('task_submissions_task_user_idx').on(table.taskId, table.userId)]
);

export const meetingOverrides = pgTable(
	'meeting_overrides',
	{
		id: serial('id').primaryKey(),
		meetingId: integer('meeting_id')
			.notNull()
			.references(() => meetings.id, { onDelete: 'cascade' }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		unlockedBy: integer('unlocked_by').references(() => users.id, { onDelete: 'set null' }),
		reason: text('reason'),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [uniqueIndex('meeting_overrides_meeting_user_idx').on(table.meetingId, table.userId)]
);
