<script lang="ts">
	import { enhance } from '$app/forms';
	import { slide } from 'svelte/transition';
	import {
		Button,
		ConfirmModal,
		FilterPills,
		Input,
		Select,
		StatusBadge,
		toast,
		type FilterPillItem,
		type SelectOption
	} from '#lib/components/ui';
	import type { ActionData, PageData } from './$types';

	type Member = PageData['members'][number];

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const PAGE_SIZE = 10;
	const BASE_PRODI_OPTIONS: SelectOption[] = [
		{ value: 'Informatika', label: 'IF — Informatika' },
		{ value: 'Teknik Komputer', label: 'TK — Teknik Komputer' },
		{ value: 'Sistem Informasi', label: 'SI — Sistem Informasi' },
		{ value: 'Bisnis Digital', label: 'BD — Bisnis Digital' }
	];

	let searchQuery = $state('');
	let roleFilter = $state('all');
	let currentPage = $state(1);

	let formMode = $state<'create' | 'edit' | null>(null);
	let editingId = $state<number | null>(null);
	let formNim = $state('');
	let formFullName = $state('');
	let formEmail = $state('');
	let formProdi = $state('Informatika');
	let formRole = $state<'member' | 'admin'>('member');
	let submitting = $state(false);

	let confirmAction = $state<{ type: 'resetPassword' | 'delete'; member: Member } | null>(null);
	let confirmOpen = $state(false);
	let confirmLoading = $state(false);
	let actionFormEl: HTMLFormElement | undefined = $state();
	let nimInputWrap: HTMLDivElement | undefined = $state();
	let expandedMemberId = $state<number | null>(null);

	const caCount = $derived(data.members.filter((m) => m.role === 'member').length);
	const phCount = $derived(data.members.filter((m) => m.role === 'admin').length);

	const filterItems = $derived<FilterPillItem[]>([
		{ value: 'all', label: 'Semua' },
		{ value: 'member', label: `Peserta (${caCount})` },
		{ value: 'admin', label: `Koordinator (${phCount})` }
	]);

	const prodiOptions = $derived<SelectOption[]>(
		BASE_PRODI_OPTIONS.some((o) => o.value === formProdi) || !formProdi
			? BASE_PRODI_OPTIONS
			: [{ value: formProdi, label: formProdi }, ...BASE_PRODI_OPTIONS]
	);

	const filteredMembers = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return data.members.filter((m) => {
			if (roleFilter !== 'all' && m.role !== roleFilter) return false;
			if (!q) return true;
			return (
				m.fullName.toLowerCase().includes(q) ||
				m.nim.toLowerCase().includes(q) ||
				(m.email?.toLowerCase().includes(q) ?? false) ||
				m.prodi.toLowerCase().includes(q)
			);
		});
	});

	const totalPages = $derived(Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE)));
	const safePage = $derived(Math.min(currentPage, totalPages));
	const pagedMembers = $derived(
		filteredMembers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
	);
	const startIndex = $derived(filteredMembers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1);
	const endIndex = $derived(Math.min(safePage * PAGE_SIZE, filteredMembers.length));

	const pageNumbers = $derived.by(() => {
		if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
		const pages = new Set([1, totalPages, safePage - 1, safePage, safePage + 1]);
		return Array.from(pages)
			.filter((p) => p >= 1 && p <= totalPages)
			.sort((a, b) => a - b);
	});

	const fieldErrors = $derived(
		form && 'errors' in form && form.errors ? (form.errors as Record<string, string>) : {}
	);

	function getInitials(name: string): string {
		const parts = name.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return '?';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
	}

	function openCreateForm() {
		formMode = 'create';
		editingId = null;
		formNim = '';
		formFullName = '';
		formEmail = '';
		formProdi = 'Informatika';
		formRole = 'member';
		queueMicrotask(() => nimInputWrap?.querySelector('input')?.focus());
	}

	function openEditForm(member: Member) {
		formMode = 'edit';
		editingId = member.id;
		formNim = member.nim;
		formFullName = member.fullName;
		formEmail = member.email ?? '';
		formProdi = member.prodi;
		formRole = member.role;
		queueMicrotask(() => nimInputWrap?.querySelector('input')?.focus());
	}

	function closeForm() {
		formMode = null;
		editingId = null;
	}

	function openConfirm(type: 'resetPassword' | 'delete', member: Member) {
		confirmAction = { type, member };
		confirmOpen = true;
	}
</script>

<svelte:head>
	<title>Kelola Anggota — Study Club Admin</title>
</svelte:head>

<!-- 1. Toolbar Row -->
<section
	aria-label="Filter dan Aksi Anggota"
	class="flex flex-wrap items-center justify-between gap-gutter-md"
>
	<div class="flex flex-wrap items-center gap-3">
		<div class="flex items-center gap-2.5">
			<h1 class="font-headline text-headline-md text-on-surface">Kelola Anggota</h1>
			<span
				class="inline-flex items-center rounded-full bg-primary-container px-3 py-1 font-label text-label-sm text-primary tabular-nums"
			>
				{data.members.length} Anggota
			</span>
		</div>

		<div class="relative flex items-center w-60">
			<span
				class="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3 pointer-events-none"
				aria-hidden="true"
			>
				search
			</span>
			<input
				id="member-search"
				type="text"
				bind:value={searchQuery}
				oninput={() => (currentPage = 1)}
				placeholder="Cari nama atau NIM..."
				class="w-full rounded-full border border-outline-variant/70 bg-surface-card pl-9 pr-3.5 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
			/>
		</div>

		<FilterPills
			variant="segmented"
			items={filterItems}
			bind:value={roleFilter}
			onchange={() => (currentPage = 1)}
		/>
	</div>

	<Button
		variant="primary"
		onclick={openCreateForm}
		class="rounded-full! px-4! py-2! shrink-0"
	>
		+ Tambah Anggota
	</Button>
</section>

<!-- 2. Inline Expandable Form Card -->
{#if formMode}
	<section
		aria-label="Form Anggota"
		class="relative bg-surface-card rounded-md border border-outline-variant/70 shadow-sm flex items-stretch"
	>
		<div class="w-1 shrink-0 bg-primary rounded-l-md" aria-hidden="true"></div>
		<form
			method="POST"
			action={formMode === 'edit' ? '?/update' : '?/create'}
			use:enhance={() => {
				submitting = true;
				return async ({ result, update }) => {
					await update({ reset: false });
					submitting = false;
					if (result.type === 'success') {
						const msg =
							(result.data as { message?: string } | undefined)?.message ??
							'Data anggota tersimpan.';
						toast.success(msg);
						closeForm();
					} else if (result.type === 'failure') {
						const msg =
							(result.data as { message?: string } | undefined)?.message ??
							'Gagal menyimpan data.';
						toast.error(msg);
					}
				};
			}}
			class="flex-1 p-gutter-md flex flex-col gap-gutter-md"
			novalidate
		>
			{#if formMode === 'edit' && editingId !== null}
				<input type="hidden" name="id" value={editingId} />
			{/if}
			<input type="hidden" name="prodi" value={formProdi} />
			<input type="hidden" name="role" value={formRole} />

			<div class="flex items-center justify-between gap-gutter-md">
				<h2 class="font-headline text-title-md font-bold text-on-surface">
					{formMode === 'edit' ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}
				</h2>
				{#if formMode === 'create'}
					<span class="font-body text-label-sm text-on-surface-muted">
						Password default: <code class="font-mono text-on-surface">peserta12345</code>
					</span>
				{/if}
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
				<div bind:this={nimInputWrap}>
					<Input
						id="input-nim"
						name="nim"
						label="NIM"
						mono
						placeholder="Contoh: 255410099"
						bind:value={formNim}
						error={fieldErrors.nim}
						required
					/>
				</div>

				<Input
					id="input-name"
					name="fullName"
					label="Nama Lengkap"
					placeholder="Nama lengkap anggota"
					bind:value={formFullName}
					error={fieldErrors.fullName}
					required
				/>

				<Input
					id="input-email"
					name="email"
					type="email"
					label="Email"
					placeholder="nama@mhs.ac.id"
					bind:value={formEmail}
					error={fieldErrors.email}
				/>

				<Select
					variant="boxed"
					label="Jurusan / Prodi"
					options={prodiOptions}
					bind:value={formProdi}
				/>

				<div class="flex flex-col gap-1.5">
					<span class="font-headline text-[13px] font-bold text-on-surface">Role</span>
					<div
						role="radiogroup"
						aria-label="Pilih Role"
						class="grid grid-cols-2 gap-1 p-1 rounded bg-surface border border-outline-variant/60 h-[38px]"
					>
						<button
							type="button"
							role="radio"
							aria-checked={formRole === 'member'}
							onclick={() => (formRole = 'member')}
							class="rounded font-label text-body-sm font-semibold transition-colors duration-state-change ease-state-change cursor-pointer {formRole ===
							'member'
								? 'bg-surface-card text-primary shadow-sm'
								: 'text-on-surface-muted hover:text-on-surface'}"
						>
							Peserta
						</button>
						<button
							type="button"
							role="radio"
							aria-checked={formRole === 'admin'}
							onclick={() => (formRole = 'admin')}
							class="rounded font-label text-body-sm font-semibold transition-colors duration-state-change ease-state-change cursor-pointer {formRole ===
							'admin'
								? 'bg-surface-card text-primary shadow-sm'
								: 'text-on-surface-muted hover:text-on-surface'}"
						>
							Koordinator
						</button>
					</div>
				</div>
			</div>

			<div class="flex items-center justify-end gap-2.5 pt-1">
				<Button variant="ghost" onclick={closeForm} disabled={submitting}>Batal</Button>
				<Button type="submit" variant="primary" loading={submitting} class="rounded! px-4! py-2!">
					{formMode === 'edit' ? 'Simpan Perubahan' : 'Simpan Anggota'}
				</Button>
			</div>
		</form>
	</section>
{/if}

<!-- 3. Member List Card -->
<section
	aria-label="Daftar Anggota"
	class="bg-surface-card rounded-md border border-outline-variant/60 shadow-sm overflow-hidden"
>
	{#if pagedMembers.length === 0}
		<div class="px-gutter-lg py-12 text-center flex flex-col items-center gap-2">
			<span class="material-symbols-outlined text-[32px] text-outline" aria-hidden="true">
				group_off
			</span>
			<p class="font-label text-label-lg text-on-surface">Tidak ada anggota ditemukan</p>
			<p class="font-body text-body-sm text-on-surface-muted">
				Coba ubah kata kunci pencarian atau filter role.
			</p>
		</div>
	{:else}
		<ul class="divide-y divide-outline-variant/40">
			{#each pagedMembers as member (member.id)}
				{@const isPH = member.role === 'admin'}
				{@const isSelf = member.id === data.currentUserId}
				{@const isExpanded = expandedMemberId === member.id}
				<li class="transition-colors duration-state-change ease-state-change">
					<div
						class="px-gutter-md py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md hover:bg-surface/60"
					>
						<div class="flex items-center gap-3.5 min-w-0">
							<div
								class="w-10 h-10 rounded-full font-headline text-label-lg flex items-center justify-center shrink-0 {isPH
									? 'bg-primary-container text-primary'
									: 'bg-surface-subtle text-on-surface'}"
							>
								{getInitials(member.fullName)}
							</div>
							<div class="min-w-0">
								<p class="font-label text-label-lg text-on-surface leading-snug truncate">
									{member.fullName}
									{#if isSelf}
										<span class="font-body text-label-sm text-primary ml-1">(Anda)</span>
									{/if}
								</p>
								<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums truncate">
									{member.nim}
								</p>
							</div>
						</div>

						<div class="flex flex-wrap items-center gap-2.5 ml-auto">
							{#if !isPH}
								<div class="hidden md:flex items-center gap-1.5">
									{#if member.pendingApprovalCount > 0}
										<span
											title="Task menunggu persetujuan Koordinator"
											class="inline-flex items-center gap-1 rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-sm text-on-warning-container tabular-nums"
										>
											<span class="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true"></span>
											{member.pendingApprovalCount} Perlu Acc
										</span>
									{/if}
									<span
										title="Kehadiran"
										class="inline-flex items-center gap-1 rounded-full bg-surface border border-outline-variant/60 px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-muted tabular-nums"
									>
										<span class="material-symbols-outlined text-[14px] text-success" aria-hidden="true">
											event_available
										</span>
										{member.attendedCount}/{member.totalMeetings}
									</span>
									<span
										title="Kelulusan Task"
										class="inline-flex items-center gap-1 rounded-full bg-surface border border-outline-variant/60 px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-muted tabular-nums"
									>
										<span class="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
											task_alt
										</span>
										{member.completedTasksCount}/{member.totalTasks}
									</span>
								</div>
							{/if}

							<span
								class="inline-flex items-center rounded-full bg-surface border border-outline-variant/60 px-2.5 py-0.5 font-label text-label-sm text-on-surface-muted"
							>
								{member.prodi}
							</span>

							<span
								class="inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-label-sm {isPH
									? 'bg-primary text-on-primary'
									: 'bg-surface border border-outline-variant/60 text-on-surface-muted'}"
							>
								{isPH ? 'Koordinator' : 'Peserta'}
							</span>

							<div class="flex items-center gap-0.5 pl-2 border-l border-outline-variant/40">
								{#if !isPH}
									<button
										type="button"
										aria-expanded={isExpanded}
										aria-label="Detail progres dan unlock"
										title="Progres & Unlock"
										onclick={() => (expandedMemberId = isExpanded ? null : member.id)}
										class="p-1.5 rounded transition-colors duration-state-change ease-state-change cursor-pointer {isExpanded
											? 'bg-primary-container text-primary'
											: 'text-on-surface-muted hover:text-primary hover:bg-surface-subtle'}"
									>
										<span class="material-symbols-outlined text-[18px]" aria-hidden="true">
											{isExpanded ? 'expand_less' : 'tune'}
										</span>
									</button>
								{/if}
								<button
									type="button"
									aria-label="Edit anggota"
									title="Edit"
									onclick={() => openEditForm(member)}
									class="p-1.5 rounded text-on-surface-muted hover:text-primary hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
								>
									<span class="material-symbols-outlined text-[18px]" aria-hidden="true">edit</span>
								</button>
								<button
									type="button"
									aria-label="Reset password"
									title="Reset Password"
									onclick={() => openConfirm('resetPassword', member)}
									class="p-1.5 rounded text-on-surface-muted hover:text-primary hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
								>
									<span class="material-symbols-outlined text-[18px]" aria-hidden="true">
										lock_reset
									</span>
								</button>
								<button
									type="button"
									aria-label="Hapus anggota"
									title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus'}
									disabled={isSelf}
									onclick={() => openConfirm('delete', member)}
									class="p-1.5 rounded text-on-surface-muted hover:text-error hover:bg-error-container transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-on-surface-muted"
								>
									<span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
								</button>
							</div>
						</div>
					</div>

					{#if isExpanded && !isPH}
						<div
							transition:slide={{ duration: 180 }}
							class="bg-surface/70 border-t border-outline-variant/40 px-gutter-md py-3 flex flex-col gap-2"
						>
							<div class="flex items-center justify-between gap-2">
								<p class="font-label text-label-sm font-semibold text-on-surface">
									Progres &amp; Akses Pertemuan
								</p>
								<span class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
									Hadir {member.attendedCount}/{member.totalMeetings} • Task {member.completedTasksCount}/{member.totalTasks}
								</span>
							</div>

							<div class="grid grid-cols-1 md:grid-cols-2 gap-2">
								{#each member.meetingProgress as mp (mp.meetingId)}
									<div
										class="rounded-DEFAULT border border-outline-variant/50 bg-surface-card/70 px-3 py-2.5 flex flex-col gap-2"
									>
										<div class="flex items-center justify-between gap-2">
											<div class="min-w-0">
												<p class="font-label text-label-sm font-semibold text-on-surface truncate">
													Pertemuan {mp.meetingNumber}: {mp.title}
												</p>
											</div>

											<div class="flex items-center gap-1.5 shrink-0">
												{#if mp.attendanceStatus === 'hadir'}
													<StatusBadge variant="success">Hadir</StatusBadge>
												{:else if mp.attendanceStatus === 'izin'}
													<StatusBadge variant="warning">Izin</StatusBadge>
												{:else if mp.attendanceStatus === 'alpha'}
													<StatusBadge variant="error">Alpha</StatusBadge>
												{:else}
													<StatusBadge variant="neutral">Belum</StatusBadge>
												{/if}
											</div>
										</div>

										<div class="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/30">
											<span class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
												Task {mp.completedTasks}/{mp.totalTasks}
											</span>

											<div class="flex items-center gap-2">
												{#if mp.hasOverride}
													<form
														method="POST"
														action="?/toggleOverride"
														use:enhance={() => {
															return async ({ result, update }) => {
																await update();
																if (result.type === 'success') {
																	toast.success('Override manual dicabut.');
																}
															};
														}}
													>
														<input type="hidden" name="userId" value={member.id} />
														<input type="hidden" name="meetingId" value={mp.meetingId} />
														<input type="hidden" name="unlock" value="false" />
														<button
															type="submit"
															class="inline-flex items-center gap-1 rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-sm text-on-warning-container hover:opacity-85 transition-opacity cursor-pointer"
														>
															<span class="material-symbols-outlined text-[13px]" aria-hidden="true">
																lock_open
															</span>
															<span>Cabut Override</span>
														</button>
													</form>
												{:else if !mp.isUnlocked}
													<form
														method="POST"
														action="?/toggleOverride"
														use:enhance={() => {
															return async ({ result, update }) => {
																await update();
																if (result.type === 'success') {
																	toast.success(`Pertemuan ${mp.meetingNumber} dibuka manual.`);
																}
															};
														}}
													>
														<input type="hidden" name="userId" value={member.id} />
														<input type="hidden" name="meetingId" value={mp.meetingId} />
														<input type="hidden" name="unlock" value="true" />
														<button
															type="submit"
															class="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
														>
															<span class="material-symbols-outlined text-[13px]" aria-hidden="true">
																lock_open
															</span>
															<span>Buka Kunci</span>
														</button>
													</form>
												{:else}
													<span class="inline-flex items-center gap-1 font-label text-label-sm text-on-success-container">
														<span class="material-symbols-outlined text-[14px]" aria-hidden="true">
															lock_open
														</span>
														<span>Terbuka</span>
													</span>
												{/if}
											</div>
										</div>

										{#if mp.tasks.length > 0}
											<div class="flex flex-col gap-1.5 pt-1 border-t border-outline-variant/25">
												{#each mp.tasks as t (t.id)}
													<div class="flex items-center justify-between gap-2 text-[12px]">
														<div class="flex items-center gap-1.5 min-w-0">
															<span
																class="w-1.5 h-1.5 rounded-full shrink-0 {t.status === 'completed'
																	? 'bg-success'
																	: t.status === 'on_progress'
																		? 'bg-warning'
																		: 'bg-outline'}"
																aria-hidden="true"
															></span>
															<span class="font-body text-on-surface truncate">{t.title}</span>
															{#if t.submissionUrl}
																<a
																	href={t.submissionUrl}
																	target="_blank"
																	rel="noopener noreferrer"
																	title="Buka link bukti"
																	aria-label="Buka link bukti {t.title}"
																	class="text-primary hover:opacity-80 shrink-0 inline-flex items-center"
																>
																	<span class="material-symbols-outlined text-[14px]" aria-hidden="true">
																		open_in_new
																	</span>
																</a>
															{/if}
														</div>

														{#if t.requiresUrl}
															<form
																method="POST"
																action="?/toggleTaskApproval"
																use:enhance={() => {
																	return async ({ result, update }) => {
																		await update();
																		if (result.type === 'success') {
																			toast.success(
																				(result.data as { message?: string } | undefined)?.message ??
																					'Status Acc diperbarui.'
																			);
																		}
																	};
																}}
																class="shrink-0"
															>
																<input type="hidden" name="userId" value={member.id} />
																<input type="hidden" name="taskId" value={t.id} />
																<input type="hidden" name="approve" value={String(!t.isApproved)} />
																<button
																	type="submit"
																	class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label text-[11px] transition-colors cursor-pointer {t.isApproved
																		? 'bg-success-container text-on-success-container hover:opacity-85'
																		: 'bg-surface border border-outline-variant/70 text-on-surface-muted hover:border-primary hover:text-primary'}"
																>
																	<span class="material-symbols-outlined text-[13px]" aria-hidden="true">
																		{t.isApproved ? 'verified' : 'check'}
																	</span>
																	<span>{t.isApproved ? 'Acc' : 'Setujui'}</span>
																</button>
															</form>
														{:else}
															<span class="font-label text-[11px] text-on-surface-muted shrink-0">
																{t.status === 'completed'
																	? 'Selesai'
																	: t.status === 'on_progress'
																		? 'On-Progress'
																		: 'Belum'}
															</span>
														{/if}
													</div>
												{/each}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<!-- Pagination Footer -->
	<div
		class="px-gutter-md py-3 border-t border-outline-variant/40 bg-surface/40 flex flex-wrap items-center justify-between gap-gutter-sm"
	>
		<p class="font-body text-body-sm text-on-surface-muted tabular-nums">
			Menampilkan <span class="font-semibold text-on-surface">{startIndex}–{endIndex}</span> dari
			<span class="font-semibold text-on-surface">{filteredMembers.length}</span> anggota
		</p>

		{#if totalPages > 1}
			<nav aria-label="Navigasi halaman anggota" class="inline-flex items-center gap-1">
				<button
					type="button"
					aria-label="Halaman sebelumnya"
					disabled={safePage <= 1}
					onclick={() => (currentPage = safePage - 1)}
					class="w-8 h-8 inline-flex items-center justify-center rounded border border-outline-variant/60 bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface disabled:text-outline disabled:cursor-not-allowed disabled:hover:bg-surface-card transition-colors duration-state-change ease-state-change cursor-pointer"
				>
					<span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
				</button>

				{#each pageNumbers as pageNum, i (pageNum)}
					{#if i > 0 && pageNum - pageNumbers[i - 1] > 1}
						<span class="px-1.5 font-body text-body-sm text-on-surface-muted select-none">…</span>
					{/if}
					<button
						type="button"
						aria-current={pageNum === safePage ? 'page' : undefined}
						onclick={() => (currentPage = pageNum)}
						class="w-8 h-8 inline-flex items-center justify-center rounded font-label text-body-sm tabular-nums transition-colors duration-state-change ease-state-change cursor-pointer {pageNum ===
						safePage
							? 'bg-primary text-on-primary font-semibold shadow-xs'
							: 'border border-outline-variant/60 bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface font-medium'}"
					>
						{pageNum}
					</button>
				{/each}

				<button
					type="button"
					aria-label="Halaman berikutnya"
					disabled={safePage >= totalPages}
					onclick={() => (currentPage = safePage + 1)}
					class="w-8 h-8 inline-flex items-center justify-center rounded border border-outline-variant/60 bg-surface-card text-on-surface-muted hover:text-on-surface hover:bg-surface disabled:text-outline disabled:cursor-not-allowed disabled:hover:bg-surface-card transition-colors duration-state-change ease-state-change cursor-pointer"
				>
					<span class="material-symbols-outlined text-[18px]" aria-hidden="true">
						chevron_right
					</span>
				</button>
			</nav>
		{/if}
	</div>
</section>

<!-- Hidden form for ConfirmModal actions -->
<form
	bind:this={actionFormEl}
	method="POST"
	action={confirmAction?.type === 'delete' ? '?/delete' : '?/resetPassword'}
	use:enhance={() => {
		confirmLoading = true;
		return async ({ result, update }) => {
			await update();
			confirmLoading = false;
			confirmOpen = false;
			if (result.type === 'success') {
				const msg =
					(result.data as { message?: string } | undefined)?.message ?? 'Aksi berhasil.';
				toast.success(msg);
			} else if (result.type === 'failure') {
				const msg =
					(result.data as { message?: string } | undefined)?.message ?? 'Aksi gagal.';
				toast.error(msg);
			}
			confirmAction = null;
		};
	}}
	class="hidden"
>
	<input type="hidden" name="id" value={confirmAction?.member.id ?? ''} />
</form>

<ConfirmModal
	bind:open={confirmOpen}
	variant={confirmAction?.type === 'delete' ? 'destructive' : 'primary'}
	icon={confirmAction?.type === 'delete' ? 'delete_forever' : 'lock_reset'}
	title={confirmAction?.type === 'delete' ? 'Hapus Anggota?' : 'Reset Password Anggota?'}
	description={confirmAction?.type === 'delete'
		? `Akun ${confirmAction.member.fullName} (${confirmAction.member.nim}) dan seluruh data presensi/task miliknya akan dihapus permanen.`
		: `Password untuk ${confirmAction?.member.fullName ?? ''} (${confirmAction?.member.nim ?? ''}) akan direset menjadi "peserta12345".`}
	confirmLabel={confirmAction?.type === 'delete' ? 'Hapus Permanen' : 'Reset Password'}
	loading={confirmLoading}
	onconfirm={() => actionFormEl?.requestSubmit()}
	oncancel={() => (confirmAction = null)}
/>
