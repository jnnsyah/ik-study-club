<script lang="ts">
	import type { Snippet } from 'svelte';
	import { navigating, page } from '$app/state';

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
	const isLoading = $derived(Boolean(navigating.to));

	const userInitial = $derived(
		(data.user?.fullName?.trim().charAt(0) || 'A').toUpperCase()
	);
	const shortName = $derived(
		data.user?.fullName?.trim().split(/\s+/).slice(0, 2).join(' ') || 'Admin'
	);
</script>

{#if isPresensi}
	{@render children()}
{:else}
	<div
		class="min-h-screen bg-surface flex flex-col {isPertemuan
			? 'lg:h-screen lg:overflow-hidden'
			: ''}"
	>
		<main
			aria-busy={isLoading || undefined}
			class="flex-1 w-full max-w-[1200px] mx-auto px-gutter-lg pt-6 flex flex-col gap-gutter-md {isPertemuan
				? 'min-h-0 pb-4'
				: 'pb-24'}"
		>
			{#if isLoading && navigating.to?.url.pathname.startsWith('/admin/pertemuan')}
				<div class="flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
					<div class="flex flex-wrap items-center gap-2">
						<div class="skeleton h-9 w-28 rounded-full"></div>
						<div class="skeleton h-9 w-28 rounded-full"></div>
						<div class="skeleton h-9 w-28 rounded-full"></div>
						<div class="skeleton h-9 w-36 rounded-full"></div>
					</div>
					<div class="skeleton h-10 w-40 rounded-full"></div>
				</div>
				<div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-5 gap-gutter-lg items-stretch">
					<section class="lg:col-span-3 bg-surface rounded-md border border-outline-variant/45 p-gutter-md flex flex-col gap-3.5">
						<div class="flex items-center justify-between border-b border-outline-variant/40 pb-3">
							<div class="skeleton h-7 w-48 rounded"></div>
							<div class="skeleton h-8 w-8 rounded"></div>
						</div>
						<div class="skeleton h-10 w-full rounded"></div>
						<div class="skeleton h-16 w-full rounded"></div>
						<div class="skeleton h-10 w-full rounded"></div>
						<div class="skeleton h-11 w-full rounded"></div>
						<div class="skeleton h-16 w-full rounded"></div>
					</section>
					<section class="lg:col-span-2 bg-surface rounded-md border border-outline-variant/45 p-gutter-md flex flex-col gap-3">
						<div class="flex items-center justify-between border-b border-outline-variant/40 pb-3">
							<div class="skeleton h-6 w-44 rounded"></div>
							<div class="skeleton h-8 w-28 rounded"></div>
						</div>
						<div class="skeleton h-16 w-full rounded"></div>
						<div class="skeleton h-16 w-full rounded"></div>
						<div class="skeleton h-16 w-full rounded"></div>
					</section>
				</div>
			{:else}
				{@render children()}
			{/if}
		</main>

		<nav
			aria-label="Navigasi Panel Admin"
			class="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-surface-card/60 backdrop-blur-xl rounded-full border border-white/60 p-1.5 flex items-center gap-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12),0_4px_12px_-4px_rgba(15,23,42,0.05)]"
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

			<span class="h-5 w-px bg-outline-variant/50 mx-0.5 shrink-0" aria-hidden="true"></span>

			<div
				class="dock-item text-on-surface font-label text-label-sm select-none cursor-default"
			>
				<span
					class="w-7 h-7 rounded-full bg-primary text-on-primary font-headline text-label-sm flex items-center justify-center shrink-0"
				>
					{userInitial}
				</span>
				<span class="dock-label">{shortName} (Koordinator)</span>
			</div>

			<form method="POST" action="/logout" class="flex">
				<button
					type="submit"
					aria-label="Keluar"
					title="Keluar"
					class="w-9 h-9 rounded-full text-on-surface-muted hover:text-error hover:bg-error-container/60 inline-flex items-center justify-center transition-colors duration-state-change ease-state-change cursor-pointer"
				>
					<span class="material-symbols-outlined text-[19px]" aria-hidden="true">logout</span>
				</button>
			</form>
		</nav>
	</div>
{/if}

<style>
	@keyframes shimmer {
		0% {
			background-position: 200% 0;
		}
		100% {
			background-position: -200% 0;
		}
	}
	.skeleton {
		background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
		background-size: 200% 100%;
		animation: shimmer 1.6s ease-in-out infinite;
	}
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
	.dock-item.is-active {
		background-color: #eff6ff;
		color: #2563eb;
	}
	.dock-item:hover {
		padding: 0 16px;
		background-color: #eff6ff;
		color: #2563eb;
	}
	.dock-item:hover .dock-label {
		max-width: 240px;
		opacity: 1;
		margin-left: 8px;
	}
</style>
