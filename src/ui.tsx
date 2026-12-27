import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { MAX_TEXT } from "../shared/event.ts";

/** The second tap of a double tap lands on what came after the first, and must do nothing. */
const DOUBLE_TAP = 400;
let newSince = Number.NEGATIVE_INFINITY;

/** One screen: fills the phone, and leaves room for the notch and the home bar. */
export function Screen({ children }: { children: ReactNode }) {
	return (
		<main
			onClickCapture={(event) => {
				if (performance.now() - newSince > DOUBLE_TAP) return;
				event.stopPropagation();
				event.preventDefault();
			}}
			className="mx-auto flex min-h-dvh max-w-md flex-col px-[min(1.25rem,6vw)] pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
		>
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
			className={`min-h-11 min-w-11 font-semibold text-accent disabled:opacity-50 ${props.className ?? ""}`}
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
		<div
			className={`rounded-3xl border border-line bg-card px-[min(1.25rem,6vw)] py-4 ${className}`}
		>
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

/** The heading of what is new on the screen: a screen reader starts here. */
export function Title({ className = "", ...rest }: ComponentProps<"h1">) {
	const title = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		newSince = performance.now();
		window.scrollTo(0, 0);
		title.current?.focus({ preventScroll: true });
	}, []);
	return (
		<h1
			ref={title}
			tabIndex={-1}
			{...rest}
			className={`text-balance outline-none! ${className || "text-3xl font-bold"}`}
		/>
	);
}

/** A sentence in the language that is learned. */
export const foreign = "font-serif font-semibold text-foreign";

type TextAreaProps = { label: string; lang?: string; value: string; onText(text: string): void };

export function TextArea({ label, lang, value, onText }: TextAreaProps) {
	return (
		<label className="block font-semibold">
			{label}
			<textarea
				lang={lang}
				value={value}
				maxLength={MAX_TEXT}
				rows={2}
				// Without spell checking the words of the other language get no red lines.
				spellCheck={!lang}
				autoCorrect={lang ? "off" : undefined}
				onChange={(event) => onText(event.target.value)}
				className="mt-2 block field-sizing-content min-h-20 w-full rounded-2xl border-2 border-line bg-card px-4 py-3 text-lg font-normal"
			/>
		</label>
	);
}
