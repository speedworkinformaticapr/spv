import { Outlet } from 'react-router-dom'

export default function Layout() {
  return (
    <div className="min-h-screen bg-[#F2F4F8] flex justify-center text-[#0B2545] font-sans antialiased">
      {/* Centered mobile-first column: max-w 480px, white background */}
      <main className="w-full max-w-[480px] min-h-screen bg-white shadow-sm flex flex-col px-5 py-6">
        <Outlet />
      </main>
    </div>
  )
}
