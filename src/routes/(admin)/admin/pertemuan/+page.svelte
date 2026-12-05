<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, ConfirmModal, DatePicker, Input, StatusBadge, toast } from '#lib/components/ui';
	import type { PageData } from './$types';

	type Meeting = PageData['meetings'][number];
	type Task = PageData['tasks'][number];

	let { data }: { data: PageData } = $props();

	let selectedMeetingId = $state<number | null>(null);
	const selectedMeeting = $derived<Meeting | undefined>(
		data.meetings.find((m) => m.id === selectedMeetingId) ?? data.meetings[0]
	);

	let formTitle = $state('');
	let formDescription = $state('');
	let formDate = $state('');
	let formStartTime = $state('15:00');
	let formEndTime = $state('17:00');
	let formMode = $state<'offline' | 'online'>('offline');
	let formLocationOrLink = $state('');
	let pickedPdfName = $state<string | null>(null);
	let pdfInputEl: HTMLInputElement | undefined = $state();
	let savingMeeting = $state(false);
	let creatingMeeting = $state(false);

	let deleteMeetingOpen = $state(false);
	let deletingMeeting = $state(false);
	let deleteMeetingFormEl: HTMLFormElement | undefined = $state();
	let removePdfFormEl: HTMLFormElement | undefined = $state();
	let removingPdf = $state(false);

	let addingTask = $state(false);
	let newTaskTitle = $state('');
	let newTaskRequiresUrl = $state(false);
	let savingNewTask = $state(false);

	let editingTaskId = $state<number | null>(null);
	let editTaskTitle = $state('');
	let editTaskRequiresUrl = $state(false);
	let savingEditTask = $state(false);

	let deleteTaskTarget = $state<Task | null>(null);
	let deleteTaskOpen = $state(false);
	let deletingTask = $state(false);
	let deleteTaskFormEl: HTMLFormElement | undefined = $state();

	let draggedTaskId = $state<number | null>(null);
	let reorderedIds = $state<number[] | null>(null);
	let reorderFormEl: HTMLFormElement | undefined = $state();
	let reorderPayload = $state('[]');

	const statusMeta = $derived.by(() => {
		const s = selectedMeeting?.status;
		if (s === 'active') return { label: 'Berlangsung', variant: 'success' as const, dot: true };
		if (s === 'completed') return { label: 'Selesai', variant: 'primary' as const, dot: false };
		return { label: 'Mendatang', variant: 'neutral' as const, dot: false };
	});

	const meetingTasks = $derived.by(() => {
		if (!selectedMeeting) return [];
		const list = data.tasks.filter((t) => t.meetingId === selectedMeeting.id);
		if (!reorderedIds) return list;
		const map = new Map(list.map((t) => [t.id, t]));
		return reorderedIds.map((id) => map.get(id)).filter((t): t is Task => Boolean(t));
	});

	$effect(() => {
		if (!selectedMeeting) return;
		formTitle = selectedMeeting.title;
		formDescription = selectedMeeting.description ?? '';
		formDate = selectedMeeting.scheduleDate;
		formStartTime = selectedMeeting.startTime;
		formEndTime = selectedMeeting.endTime;
		formMode = selectedMeeting.mode;
		formLocationOrLink = selectedMeeting.locationOrLink;
		pickedPdfName = null;
		if (pdfInputEl) pdfInputEl.value = '';
		reorderedIds = null;
		editingTaskId = null;
		addingTask = false;
	});

	function startEditTask(task: Task) {
		addingTask = false;
		editingTaskId = task.id;
		editTaskTitle = task.title;
		editTaskRequiresUrl = task.requiresUrl;
	}

	function handleDropOnTask(targetId: number) {
		if (draggedTaskId === null || draggedTaskId === targetId) return;
		const ids = meetingTasks.map((t) => t.id);
		const fromIdx = ids.indexOf(draggedTaskId);
		const toIdx = ids.indexOf(targetId);
		if (fromIdx === -1 || toIdx === -1) return;
		ids.splice(fromIdx, 1);
		ids.splice(toIdx, 0, draggedTaskId);
		reorderedIds = ids;
		reorderPayload = JSON.stringify(ids);
		draggedTaskId = null;
		queueMicrotask(() => reorderFormEl?.requestSubmit());
	}
</script>

<svelte:head>
	<title>Kelola Pertemuan — Study Club Admin</title>
</svelte:head>

<!-- 1. Dynamic Meeting Selector Bar -->
<section
	aria-label="Navigasi Pertemuan"
	class="shrink-0 flex flex-wrap items-center justify-between gap-gutter-md"
>
	<div class="flex flex-wrap items-center gap-2">
		<div role="tablist" aria-label="Pilih Pertemuan" class="flex flex-wrap items-center gap-2">
			{#each data.meetings as m (m.id)}
				{@const active = selectedMeeting?.id === m.id}
				<button
					type="button"
					role="tab"
					aria-selected={active}
					onclick={() => (selectedMeetingId = m.id)}
					class="px-4 py-2 rounded-full font-label text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer {active
						? 'bg-primary text-on-primary shadow-sm'
						: 'bg-surface-subtle/50 border border-outline-variant/50 text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle'}"
				>
					Pertemuan {m.meetingNumber}
				</button>
			{/each}
		</div>

		<form
			method="POST"
			action="?/createMeeting"
			use:enhance={() => {
				creatingMeeting = true;
				return async ({ result, update }) => {
					await update();
					creatingMeeting = false;
					if (result.type === 'success') {
						const payload = result.data as { createdMeetingId?: number; message?: string } | undefined;
						if (payload?.createdMeetingId) selectedMeetingId = payload.createdMeetingId;
						if (payload?.message) toast.success(payload.message);
					} else if (result.type === 'failure') {
						toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal menambah pertemuan.');
					}
				};
			}}
		>
			<button
				type="submit"
				disabled={creatingMeeting}
				class="px-4 py-2 rounded-full border border-dashed border-outline text-on-surface-muted hover:border-primary hover:text-primary bg-transparent font-label text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
			>
				{creatingMeeting ? 'Menambah...' : '+ Tambah Pertemuan'}
			</button>
		</form>
	</div>

	<a
		href={selectedMeeting ? `/admin/presensi?meeting=${selectedMeeting.id}` : '/admin/presensi'}
		class="inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-label text-label-lg text-on-primary shadow-sm transition-opacity duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success focus-visible:ring-offset-2"
		style="background-color: #047857;"
	>
		<span>Panel Presensi</span>
	</a>
</section>

{#if !selectedMeeting}
	<section class="bg-surface-card rounded-md border border-outline-variant/60 p-12 text-center shadow-sm">
		<p class="font-headline text-title-md font-bold text-on-surface">Belum ada pertemuan</p>
		<p class="font-body text-body-sm text-on-surface-muted mt-1">
			Klik "+ Tambah Pertemuan" untuk membuat pertemuan pertama.
		</p>
	</section>
{:else}
	<!-- 2. Two-Column Grid (60% / 40%), bounded height on desktop -->
	<div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-5 gap-gutter-lg items-stretch">
		<!-- Left Column (60%): Detail Pertemuan -->
		<section
			class="lg:col-span-3 min-h-0 bg-surface rounded-md border border-outline-variant/45 p-gutter-md pb-16 flex flex-col gap-3 overflow-y-auto custom-scroll"
		>
			<div class="flex items-center justify-between gap-gutter-md border-b border-outline-variant/40 pb-2.5 shrink-0">
				<div class="flex items-center gap-2.5 min-w-0">
					<h1 class="font-headline text-headline-md text-on-surface truncate">
						Detail Pertemuan {selectedMeeting.meetingNumber}
					</h1>
					<StatusBadge variant={statusMeta.variant} dot={statusMeta.dot}>
						{statusMeta.label}
					</StatusBadge>
				</div>

				<button
					type="button"
					aria-label="Hapus pertemuan"
					title="Hapus pertemuan"
					onclick={() => (deleteMeetingOpen = true)}
					class="p-2 rounded text-error/80 hover:text-error hover:bg-error-container transition-colors duration-state-change ease-state-change cursor-pointer shrink-0"
				>
					<span class="material-symbols-outlined text-[20px]" aria-hidden="true">delete</span>
				</button>
			</div>

			<form
				method="POST"
				action="?/updateMeeting"
				enctype="multipart/form-data"
				use:enhance={() => {
					savingMeeting = true;
					return async ({ result, update }) => {
						await update({ reset: false });
						savingMeeting = false;
						if (result.type === 'success') {
							pickedPdfName = null;
							toast.success((result.data as { message?: string } | undefined)?.message ?? 'Perubahan disimpan.');
						} else if (result.type === 'failure') {
							toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal menyimpan.');
						}
					};
				}}
				class="flex-1 flex flex-col gap-3"
				novalidate
			>
				<input type="hidden" name="id" value={selectedMeeting.id} />
				<input type="hidden" name="scheduleDate" value={formDate} />
				<input type="hidden" name="startTime" value={formStartTime} />
				<input type="hidden" name="endTime" value={formEndTime} />
				<input type="hidden" name="mode" value={formMode} />

				<Input
					id="meeting-title"
					name="title"
					label="Judul Pertemuan"
					bind:value={formTitle}
					class="[&_input]:bg-surface-card/55"
					required
				/>

				<label class="flex flex-col gap-1">
					<span class="font-headline text-[13px] font-bold text-on-surface">Deskripsi Materi</span>
					<textarea
						name="description"
						rows="2"
						bind:value={formDescription}
						class="w-full rounded-DEFAULT border border-outline-variant bg-surface-card/55 px-3 py-1.5 font-body text-body-sm text-on-surface focus:border-primary focus:bg-surface-card/85 focus:outline-none focus:ring-2 focus:ring-primary/25 resize-none"
					></textarea>
				</label>

				<DatePicker
					label="Waktu Mulai & Selesai"
					placeholder="Pilih tanggal & jam pertemuan"
					withTime={true}
					bind:date={formDate}
					bind:startTime={formStartTime}
					bind:endTime={formEndTime}
					class="[&>button]:bg-surface-card/55"
				/>

				<!-- Mode Pelaksanaan -->
				<div class="flex flex-col gap-2">
					<span class="font-headline text-[13px] font-bold text-on-surface">Mode Pelaksanaan</span>
					<div
						role="radiogroup"
						aria-label="Mode Pelaksanaan"
						class="grid grid-cols-2 gap-1 p-1 rounded bg-surface-subtle/40 border border-outline-variant/50"
					>
						<button
							type="button"
							role="radio"
							aria-checked={formMode === 'offline'}
							onclick={() => (formMode = 'offline')}
							class="py-1.5 px-3 rounded font-label text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer {formMode ===
							'offline'
								? 'bg-surface-card/80 text-primary shadow-xs'
								: 'text-on-surface-muted hover:text-on-surface'}"
						>
							Offline (Ruangan)
						</button>
						<button
							type="button"
							role="radio"
							aria-checked={formMode === 'online'}
							onclick={() => (formMode = 'online')}
							class="py-1.5 px-3 rounded font-label text-label-lg transition-colors duration-state-change ease-state-change cursor-pointer {formMode ===
							'online'
								? 'bg-surface-card/80 text-primary shadow-xs'
								: 'text-on-surface-muted hover:text-on-surface'}"
						>
							Online (Link Zoom)
						</button>
					</div>

					<Input
						id="meeting-location-link"
						name="locationOrLink"
						aria-label={formMode === 'online' ? 'Link Zoom Meeting' : 'Lokasi Ruangan'}
						mono={formMode === 'online'}
						placeholder={formMode === 'online'
							? 'https://zoom.us/j/...'
							: 'Lab Komputer 2 — Gedung A'}
						bind:value={formLocationOrLink}
						class="[&_input]:bg-surface-card/55"
						required
					/>
				</div>

				<!-- PDF Slide Dropzone -->
				<div class="flex flex-col gap-1">
					<span class="font-headline text-[13px] font-bold text-on-surface">Slide Materi (PDF)</span>
					<input
						bind:this={pdfInputEl}
						type="file"
						name="pdfFile"
						accept="application/pdf,.pdf"
						onchange={(e) => {
							const f = (e.currentTarget as HTMLInputElement).files?.[0];
							pickedPdfName = f ? f.name : null;
						}}
						class="hidden"
					/>
					<div
						class="rounded border-2 border-dashed border-outline-variant bg-surface px-gutter-md py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
					>
						<div class="flex items-center gap-3 min-w-0">
							<div
								class="w-9 h-9 rounded bg-error-container text-error flex items-center justify-center shrink-0"
							>
								<span class="material-symbols-outlined text-[20px]" aria-hidden="true">
									picture_as_pdf
								</span>
							</div>
							<div class="min-w-0">
								<p class="font-label text-body-sm font-semibold text-on-surface truncate">
									{pickedPdfName ?? selectedMeeting.pdfFileName ?? 'Belum ada slide PDF'}
								</p>
								<p class="font-body text-label-sm text-on-surface-muted">
									{#if pickedPdfName}
										Siap diunggah saat simpan
									{:else if selectedMeeting.pdfStoragePath}
										Siap ditampilkan ke peserta
									{:else}
										Maksimal 20 MB (.pdf)
									{/if}
								</p>
							</div>
						</div>

						<div class="flex items-center gap-2 shrink-0">
							{#if selectedMeeting.pdfStoragePath}
								<a
									href="/api/files/{selectedMeeting.id}"
									target="_blank"
									rel="noopener noreferrer"
									class="inline-flex items-center gap-1.5 rounded border border-outline-variant bg-surface-card/60 px-3 py-1.5 font-label text-body-sm font-semibold text-on-surface hover:bg-surface-subtle transition-colors duration-state-change ease-state-change"
								>
									<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
										visibility
									</span>
									<span>Preview</span>
								</a>
							{/if}
							<button
								type="button"
								onclick={() => pdfInputEl?.click()}
								class="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary-container px-3 py-1.5 font-label text-body-sm font-semibold text-primary hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
							>
								<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
									upload_file
								</span>
								<span>{selectedMeeting.pdfFileName || pickedPdfName ? 'Ganti PDF' : 'Upload PDF'}</span>
							</button>
							{#if pickedPdfName || selectedMeeting.pdfFileName || selectedMeeting.pdfStoragePath}
								<button
									type="button"
									disabled={removingPdf}
									aria-label="Hapus PDF"
									title="Hapus PDF"
									onclick={() => {
										if (pickedPdfName) {
											pickedPdfName = null;
											if (pdfInputEl) pdfInputEl.value = '';
										} else {
											removePdfFormEl?.requestSubmit();
										}
									}}
									class="p-1.5 rounded border border-outline-variant/60 text-on-surface-muted hover:text-error hover:bg-error-container hover:border-error/30 transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
								>
									<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
										delete
									</span>
								</button>
							{/if}
						</div>
					</div>
				</div>

				<div class="mt-auto pt-2.5 border-t border-outline-variant/40 flex items-center justify-end">
					<Button type="submit" variant="primary" icon="save" loading={savingMeeting} class="py-2!">
						Simpan Perubahan
					</Button>
				</div>
			</form>
		</section>

		<!-- Right Column (40%): Daftar Task (Internal Scroll) -->
		<section
			class="lg:col-span-2 min-h-0 h-full bg-surface rounded-md border border-outline-variant/45 p-gutter-md flex flex-col gap-3"
		>
			<div class="flex items-center justify-between gap-gutter-sm border-b border-outline-variant/40 pb-2.5 shrink-0">
				<h2 class="font-headline text-title-md font-bold text-on-surface">
					Daftar Task Pertemuan {selectedMeeting.meetingNumber}
				</h2>
				<Button
					variant="primary"
					onclick={() => {
						editingTaskId = null;
						addingTask = true;
						newTaskTitle = '';
						newTaskRequiresUrl = false;
					}}
					class="rounded! px-3! py-1.5! text-body-sm! shrink-0 whitespace-nowrap"
				>
					+ Tambah Task
				</Button>
			</div>

			<ul class="flex-1 min-h-0 overflow-y-auto custom-scroll flex flex-col gap-2.5 pr-1 pb-16">
				{#each meetingTasks as task (task.id)}
					{#if editingTaskId === task.id}
						<li
							class="rounded border-2 border-primary bg-surface-card/70 px-3 py-3 flex items-start gap-2.5 shadow-sm shrink-0"
						>
							<span
								class="material-symbols-outlined text-[20px] text-outline mt-2 shrink-0 select-none"
								aria-hidden="true"
							>
								drag_indicator
							</span>
							<form
								method="POST"
								action="?/updateTask"
								use:enhance={() => {
									savingEditTask = true;
									return async ({ result, update }) => {
										await update();
										savingEditTask = false;
										if (result.type === 'success') {
											editingTaskId = null;
											toast.success('Task diperbarui.');
										} else if (result.type === 'failure') {
											toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal memperbarui task.');
										}
									};
								}}
								class="flex-1 min-w-0 flex items-start gap-2"
							>
								<input type="hidden" name="id" value={task.id} />
								<input type="hidden" name="requiresUrl" value={String(editTaskRequiresUrl)} />

								<div class="flex-1 min-w-0 flex flex-col gap-2.5">
									<input
										type="text"
										name="title"
										aria-label="Edit judul task"
										bind:value={editTaskTitle}
										class="w-full rounded border border-primary/50 bg-surface-card px-2.5 py-1.5 font-label text-body-sm font-semibold text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
										required
									/>
									<div class="flex items-center justify-between gap-2">
										<span class="font-label text-label-sm text-on-surface-muted">
											Wajib Link Bukti
										</span>
										<button
											type="button"
											role="switch"
											aria-checked={editTaskRequiresUrl}
											aria-label="Toggle Wajib Link Bukti"
											onclick={() => (editTaskRequiresUrl = !editTaskRequiresUrl)}
											class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-state-change ease-state-change {editTaskRequiresUrl
												? 'bg-primary'
												: 'bg-outline-variant'}"
										>
											<span
												class="inline-block h-4 w-4 transform rounded-full bg-pure-white shadow-sm transition-transform duration-state-change ease-state-change {editTaskRequiresUrl
													? 'translate-x-4'
													: 'translate-x-0'}"
											></span>
										</button>
									</div>
								</div>

								<div class="flex items-center gap-1 shrink-0 pt-0.5">
									<button
										type="submit"
										disabled={savingEditTask}
										aria-label="Simpan edit task"
										title="Simpan"
										class="p-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
									>
										<span class="material-symbols-outlined text-[16px]" aria-hidden="true">check</span>
									</button>
									<button
										type="button"
										onclick={() => (editingTaskId = null)}
										aria-label="Batal edit task"
										title="Batal"
										class="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
									>
										<span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
									</button>
								</div>
							</form>
						</li>
					{:else}
						<li
							draggable="true"
							ondragstart={() => (draggedTaskId = task.id)}
							ondragend={() => (draggedTaskId = null)}
							ondragover={(e) => e.preventDefault()}
							ondrop={() => handleDropOnTask(task.id)}
							class="rounded border border-outline-variant/60 bg-surface-card/55 px-3 py-2.5 flex items-start gap-2.5 hover:border-primary/40 hover:bg-surface-card/80 transition-colors duration-state-change ease-state-change cursor-grab active:cursor-grabbing shrink-0 {draggedTaskId ===
							task.id
								? 'opacity-50'
								: ''}"
						>
							<span
								class="material-symbols-outlined text-[20px] text-outline mt-0.5 shrink-0 select-none"
								aria-hidden="true"
							>
								drag_indicator
							</span>
							<div class="flex-1 min-w-0 flex flex-col gap-1">
								<p class="font-label text-label-lg text-on-surface leading-snug">
									{task.title}
								</p>
								{#if task.requiresUrl}
									<div>
										<span
											class="inline-flex items-center rounded-full bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-primary"
										>
											Wajib Link Bukti
										</span>
									</div>
								{/if}
							</div>
							<div class="flex items-center gap-1 shrink-0">
								<button
									type="button"
									aria-label="Edit task"
									onclick={() => startEditTask(task)}
									class="p-1.5 rounded text-on-surface-muted hover:text-primary hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
								>
									<span class="material-symbols-outlined text-[18px]" aria-hidden="true">edit</span>
								</button>
								<button
									type="button"
									aria-label="Hapus task"
									onclick={() => {
										deleteTaskTarget = task;
										deleteTaskOpen = true;
									}}
									class="p-1.5 rounded text-on-surface-muted hover:text-error hover:bg-error-container transition-colors duration-state-change ease-state-change cursor-pointer"
								>
									<span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
								</button>
							</div>
						</li>
					{/if}
				{/each}

				{#if addingTask}
					<li
						class="rounded border-2 border-primary bg-surface-card/70 px-3 py-3 flex items-start gap-2.5 shadow-sm shrink-0"
					>
						<form
							method="POST"
							action="?/createTask"
							use:enhance={() => {
								savingNewTask = true;
								return async ({ result, update }) => {
									await update();
									savingNewTask = false;
									if (result.type === 'success') {
										addingTask = false;
										newTaskTitle = '';
										toast.success('Task ditambahkan.');
									} else if (result.type === 'failure') {
										toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal menambah task.');
									}
								};
							}}
							class="flex-1 min-w-0 flex items-start gap-2"
						>
							<input type="hidden" name="meetingId" value={selectedMeeting.id} />
							<input type="hidden" name="requiresUrl" value={String(newTaskRequiresUrl)} />

							<div class="flex-1 min-w-0 flex flex-col gap-2.5">
								<input
									type="text"
									name="title"
									placeholder="Judul task baru..."
									bind:value={newTaskTitle}
									class="w-full rounded border border-primary/50 bg-surface-card px-2.5 py-1.5 font-label text-body-sm font-semibold text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
									required
								/>
								<div class="flex items-center justify-between gap-2">
									<span class="font-label text-label-sm text-on-surface-muted">Wajib Link Bukti</span>
									<button
										type="button"
										role="switch"
										aria-checked={newTaskRequiresUrl}
										aria-label="Toggle Wajib Link Bukti"
										onclick={() => (newTaskRequiresUrl = !newTaskRequiresUrl)}
										class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-state-change ease-state-change {newTaskRequiresUrl
											? 'bg-primary'
											: 'bg-outline-variant'}"
									>
										<span
											class="inline-block h-4 w-4 transform rounded-full bg-pure-white shadow-sm transition-transform duration-state-change ease-state-change {newTaskRequiresUrl
												? 'translate-x-4'
												: 'translate-x-0'}"
										></span>
									</button>
								</div>
							</div>

							<div class="flex items-center gap-1 shrink-0 pt-0.5">
								<button
									type="submit"
									disabled={savingNewTask}
									aria-label="Simpan task baru"
									title="Simpan"
									class="p-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
								>
									<span class="material-symbols-outlined text-[16px]" aria-hidden="true">check</span>
								</button>
								<button
									type="button"
									onclick={() => (addingTask = false)}
									aria-label="Batal tambah task"
									title="Batal"
									class="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change ease-state-change cursor-pointer"
								>
									<span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
								</button>
							</div>
						</form>
					</li>
				{:else if meetingTasks.length === 0}
					<li class="rounded border border-dashed border-outline-variant p-6 text-center">
						<p class="font-body text-body-sm text-on-surface-muted">
							Belum ada task untuk pertemuan ini.
						</p>
					</li>
				{/if}
			</ul>
		</section>
	</div>
{/if}

<form
	bind:this={reorderFormEl}
	method="POST"
	action="?/reorderTasks"
	use:enhance={() => {
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'failure') {
				reorderedIds = null;
				toast.error('Gagal menyimpan urutan task.');
			}
		};
	}}
	class="hidden"
>
	<input type="hidden" name="order" value={reorderPayload} />
</form>

<form
	bind:this={deleteMeetingFormEl}
	method="POST"
	action="?/deleteMeeting"
	use:enhance={() => {
		deletingMeeting = true;
		return async ({ result, update }) => {
			await update();
			deletingMeeting = false;
			deleteMeetingOpen = false;
			if (result.type === 'success') {
				selectedMeetingId = null;
				toast.success('Pertemuan dihapus.');
			} else if (result.type === 'failure') {
				toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal menghapus.');
			}
		};
	}}
	class="hidden"
>
	<input type="hidden" name="id" value={selectedMeeting?.id ?? ''} />
</form>

<form
	bind:this={removePdfFormEl}
	method="POST"
	action="?/removePdf"
	use:enhance={() => {
		removingPdf = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			removingPdf = false;
			if (result.type === 'success') {
				toast.success('Slide PDF dihapus.');
			} else if (result.type === 'failure') {
				toast.error((result.data as { message?: string } | undefined)?.message ?? 'Gagal menghapus PDF.');
			}
		};
	}}
	class="hidden"
>
	<input type="hidden" name="id" value={selectedMeeting?.id ?? ''} />
</form>

<form
	bind:this={deleteTaskFormEl}
	method="POST"
	action="?/deleteTask"
	use:enhance={() => {
		deletingTask = true;
		return async ({ result, update }) => {
			await update();
			deletingTask = false;
			deleteTaskOpen = false;
			deleteTaskTarget = null;
			if (result.type === 'success') toast.success('Task dihapus.');
		};
	}}
	class="hidden"
>
	<input type="hidden" name="id" value={deleteTaskTarget?.id ?? ''} />
</form>

<ConfirmModal
	bind:open={deleteMeetingOpen}
	variant="destructive"
	icon="delete_forever"
	title="Hapus Pertemuan {selectedMeeting?.meetingNumber ?? ''}?"
	description="Seluruh task, sesi presensi, dan file PDF materi pertemuan ini akan ikut terhapus permanen."
	confirmLabel="Hapus Pertemuan"
	loading={deletingMeeting}
	onconfirm={() => deleteMeetingFormEl?.requestSubmit()}
/>

<ConfirmModal
	bind:open={deleteTaskOpen}
	variant="destructive"
	icon="delete"
	title="Hapus Task?"
	description="Task &quot;{deleteTaskTarget?.title ?? ''}&quot; dan seluruh progres pengumpulan peserta untuk task ini akan dihapus."
	confirmLabel="Hapus Task"
	loading={deletingTask}
	onconfirm={() => deleteTaskFormEl?.requestSubmit()}
	oncancel={() => (deleteTaskTarget = null)}
/>
