import type { ComponentProps, ReactNode } from "react";

/** One screen: fills the phone, and leaves room for the notch and the home bar. */
export function Screen({ children }: { children: ReactNode }) {
	return (
		<main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
			{children}
		</main>
	);
}

const LOOKS = {
	main: "bg-accent text-accent-ink",
	other: "border-2 border-accent text-accent",
};

export function Button({
	look = "main",
	...rest
}: ComponentProps<"button"> & { look?: keyof typeof LOOKS }) {
	return (
		<button
			type="button"
			{...rest}
			className={`min-h-14 w-full rounded-full px-3 py-2 text-lg leading-tight font-bold disabled:opacity-50 ${LOOKS[look]}`}
		/>
	);
}

export function TextButton(props: ComponentProps<"button">) {
	return (
		<button
			type="button"
			{...props}
			className={`min-h-11 font-semibold text-accent disabled:opacity-50 ${props.className ?? ""}`}
		/>
	);
}

type PlayProps = { label: string; caption?: string; onClick(): void };

export function PlayButton({ label, caption, onClick }: PlayProps) {
	const button = (
		<button
			type="button"
			aria-label={label}
			onClick={onClick}
			className="flex size-12 flex-none items-center justify-center rounded-full border-2 border-accent bg-accent-soft text-accent"
		>
			<svg viewBox="0 0 18 20" className="ml-0.5 h-5" aria-hidden="true">
				<path d="M2 1.5v17l15-8.5z" fill="currentColor" />
			</svg>
		</button>
	);
	if (!caption) return button;
	return (
		<div className="flex flex-none flex-col items-center gap-1 text-sm font-semibold text-quiet">
			{button}
			<span aria-hidden="true">{caption}</span>
		</div>
	);
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
	return (
		<div className={`rounded-3xl border border-line bg-card px-5 py-4 ${className}`}>
			{children}
		</div>
	);
}

export function Problem({ children }: { children: ReactNode }) {
	return (
		<p role="alert" className="font-medium text-problem">
			{children}
		</p>
	);
}
