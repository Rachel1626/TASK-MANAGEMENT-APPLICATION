import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <nav className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <h1 className="text-xl font-bold text-indigo-600">TaskFlow</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600 hidden sm:block">{user?.username}</span>
          <button
            onClick={logout}
            className="text-sm text-gray-500 hover:text-red-600 font-medium transition"
          >
            Sign out
          </button>
        </div>
      </div>
    </nav>
  );
}
