import Spinner from './Spinner.jsx'

export default function PrimaryButton({ children, loading, loadingLabel, disabled, ...props }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading}
      className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-primary to-primary-dark px-4 text-sm font-semibold text-white shadow-md shadow-primary/25 transition enabled:cursor-pointer enabled:hover:brightness-110 disabled:cursor-wait disabled:opacity-75"
    >
      {loading ? loadingLabel : children}
      {loading && <Spinner />}
    </button>
  )
}
