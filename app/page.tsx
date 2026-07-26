'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Heart, Users, MessageSquare, Zap } from 'lucide-react';

export default function Page() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      router.push('/feed');
    }
  }, [router]);

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-blue-600">OneCircle</h1>
          <nav className="flex items-center gap-6">
            <Link href="/login" className="text-gray-700 hover:text-blue-600 font-semibold">
              Login
            </Link>
            <Link
              href="/register"
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg transition"
            >
              Sign Up
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-5xl font-bold text-gray-900 mb-6">
              Connect with Your Circle
            </h2>
            <p className="text-xl text-gray-700 mb-8">
              Share your stories, connect with friends, and discover a world of possibilities. Join OneCircle today and be part of a vibrant community.
            </p>
            <div className="flex gap-4">
              <Link
                href="/register"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-lg transition"
              >
                Get Started
              </Link>
              <Link
                href="/login"
                className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50 font-bold py-3 px-8 rounded-lg transition"
              >
                Login
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <Heart className="w-12 h-12 text-red-500 mb-4" />
              <h3 className="text-xl font-bold mb-2">Share Your Moments</h3>
              <p className="text-gray-600">Post photos, videos, and thoughts to share with your circle.</p>
            </div>
            <div className="bg-white rounded-lg shadow-lg p-6">
              <Users className="w-12 h-12 text-blue-500 mb-4" />
              <h3 className="text-xl font-bold mb-2">Build Connections</h3>
              <p className="text-gray-600">Find and connect with friends and make new ones.</p>
            </div>
            <div className="bg-white rounded-lg shadow-lg p-6">
              <MessageSquare className="w-12 h-12 text-green-500 mb-4" />
              <h3 className="text-xl font-bold mb-2">Chat & Message</h3>
              <p className="text-gray-600">Stay in touch with real-time messaging.</p>
            </div>
            <div className="bg-white rounded-lg shadow-lg p-6">
              <Zap className="w-12 h-12 text-yellow-500 mb-4" />
              <h3 className="text-xl font-bold mb-2">Discover More</h3>
              <p className="text-gray-600">Explore events, groups, and exciting content.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-white py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-4xl font-bold text-center mb-12">Features</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="bg-blue-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Heart className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Posts & Stories</h3>
              <p className="text-gray-600">Share your moments with beautiful posts and stories that disappear after 24 hours.</p>
            </div>
            <div className="text-center">
              <div className="bg-green-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Users className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Groups & Circles</h3>
              <p className="text-gray-600">Create and join groups to connect with people who share your interests.</p>
            </div>
            <div className="text-center">
              <div className="bg-purple-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <MessageSquare className="w-8 h-8 text-purple-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Messaging</h3>
              <p className="text-gray-600">Chat one-on-one or in groups with real-time messaging.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-blue-600 py-20">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-4xl font-bold text-white mb-6">Ready to Join OneCircle?</h2>
          <p className="text-xl text-blue-100 mb-8">
            Start connecting with your circle today and enjoy a world of possibilities.
          </p>
          <Link
            href="/register"
            className="bg-white text-blue-600 hover:bg-blue-50 font-bold py-3 px-8 rounded-lg transition inline-block"
          >
            Sign Up Now
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <p>&copy; 2026 OneCircle. All rights reserved.</p>
        </div>
      </footer>
    </main>
  );
}
