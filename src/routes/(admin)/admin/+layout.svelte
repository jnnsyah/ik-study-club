<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';

	interface Props {
		children: Snippet;
		data: {
			user: App.Locals['user'];
		};
	}

	let { children, data }: Props = $props();

	const isPresensi = $derived(page.url.pathname.startsWith('/admin/presensi'));
	const isPertemuan = $derived(page.url.pathname.startsWith('/admin/pertemuan'));
	const isAnggota = $derived(page.url.pathname.startsWith('/admin/anggota'));

	const userInitial = $derived(
		(data.user?.fullName?.trim().charAt(0) || 'A').toUpperCase()
	);
</script>

{#if isPresensi}
	{@render children()}
{:else}
	<div class="min-h-screen bg-surface flex flex-col">
		<header class="bg-surface-card border-b border-outline-variant/50">
			<div
				class="max-w-[1120px] mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
			>
				<div class="flex items-center gap-3 min-w-0">
					<div class="w-9 h-9 rounded bg-primary flex items-center justify-center shrink-0">
						<span class="material-symbols-outlined text-[20px] text-on-primary" aria-hidden="true">
							school
						</span>
					</div>
					<div class="min-w-0">
						<p class="font-headline text-title-md font-bold text-on-surface leading-tight truncate">
							Study Club — UKM Informatika &amp; Komputer
						</p>
						<p class="font-body text-body-sm text-on-surface-muted leading-tight mt-0.5">
							Batch 1: Publish our Project
						</p>
					</div>
				</div>

				<div class="flex items-center gap-2 shrink-0">
					<div
						class="inline-flex items-center gap-2.5 rounded-full border border-outline-variant/60 bg-surface px-3 py-1.5"
					>
						<span
							class="w-6 h-6 rounded-full bg-primary text-on-primary font-headline text-label-sm flex items-center justify-center"
						>
							{userInitial}
						</span>
						<span class="font-label text-label-lg text-on-surface">
							{data.user?.fullName ?? 'Admin'} (PH)
						</span>
					</div>

					<form method="POST" action="/logout">
						<button
							type="submit"
							aria-label="Keluar"
							title="Keluar"
							class="w-9 h-9 rounded-full border border-outline-variant/60 bg-surface-card text-on-surface-muted hover:text-error hover:bg-error-container/50 inline-flex items-center justify-center transition-colors duration-state-change ease-state-change cursor-pointer"
						>
							<span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
						</button>
					</form>
				</div>
			</div>
		</header>

		<main
			class="flex-1 w-full max-w-[1120px] mx-auto px-gutter-lg pt-gutter-md pb-6 flex flex-col gap-gutter-md"
		>
			{@render children()}
		</main>

		<nav
			aria-label="Navigasi Panel Admin"
			class="sticky bottom-6 mx-auto mb-6 z-40 bg-surface-card rounded-full border border-outline-variant/70 p-1.5 flex items-center gap-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12),0_4px_12px_-4px_rgba(15,23,42,0.06)]"
		>
			<a
				href="/admin/pertemuan"
				aria-current={isPertemuan ? 'page' : undefined}
				class="dock-item font-label text-label-lg {isPertemuan
					? 'is-active'
					: 'text-on-surface-muted'}"
			>
				<span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
					calendar_month
				</span>
				<span class="dock-label">Pertemuan</span>
			</a>

			<a
				href="/admin/anggota"
				aria-current={isAnggota ? 'page' : undefined}
				class="dock-item font-label text-label-lg {isAnggota ? 'is-active' : 'text-on-surface-muted'}"
			>
				<span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
					group
				</span>
				<span class="dock-label">Anggota</span>
			</a>
		</nav>
	</div>
{/if}

<style>
	.dock-item {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 40px;
		padding: 0 10px;
		border-radius: 9999px;
		transition:
			background-color 150ms ease-out,
			color 150ms ease-out,
			padding 200ms ease-out;
	}
	.dock-item .dock-label {
		max-width: 0;
		opacity: 0;
		overflow: hidden;
		white-space: nowrap;
		margin-left: 0;
		transition:
			max-width 220ms cubic-bezier(0.2, 0, 0, 1),
			opacity 160ms ease-out,
			margin-left 200ms ease-out;
	}
	.dock-item.is-active,
	.dock-item:hover {
		padding: 0 16px;
		background-color: #eff6ff;
		color: #2563eb;
	}
	.dock-item.is-active .dock-label,
	.dock-item:hover .dock-label {
		max-width: 140px;
		opacity: 1;
		margin-left: 8px;
	}
</style>
