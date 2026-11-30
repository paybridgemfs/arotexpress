import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { checkLoginRateLimit, recordLoginFailure, resetLoginRateLimit } from '@/app/lib/rateLimit';
import { getJwtSecret } from '@/app/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const blockCheck = checkLoginRateLimit(req, 'rider_login');
    if (blockCheck.blocked) {
      return NextResponse.json(
        { error: `বারবার ভুল তথ্য দেওয়ার কারণে আপনার আইপি (IP) থেকে ১৫ মিনিটের জন্য লগইন সাময়িকভাবে ব্লক করা হয়েছে। দয়া করে ${blockCheck.minutesLeft} মিনিট পরে চেষ্টা করুন।` },
        { status: 429 }
      );
    }

    const { phone, password } = await req.json();
    if (!phone || !password) {
      return NextResponse.json({ error: 'মোবাইল নম্বর ও পাসওয়ার্ড দিন' }, { status: 400 });
    }

    const DBManager = await getDB();
    const rider = DBManager.findRiderByPhone(phone.trim());
    if (!rider) {
      recordLoginFailure(req, 'rider_login');
      return NextResponse.json({ error: 'রাইডার খুঁজে পাওয়া যায়নি' }, { status: 401 });
    }

    if (!rider.is_active) {
      return NextResponse.json({ error: 'আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।' }, { status: 403 });
    }

    const isMatch = await bcrypt.compare(password.trim(), rider.password_hash);
    if (!isMatch) {
      recordLoginFailure(req, 'rider_login');
      return NextResponse.json({ error: 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।' }, { status: 401 });
    }

    resetLoginRateLimit(req, 'rider_login');

    const token = jwt.sign(
      { id: rider.id, name: rider.name, phone: rider.phone, role: 'rider' },
      getJwtSecret(),
      { expiresIn: '30d' }
    );

    return NextResponse.json({
      token,
      rider: {
        id: rider.id,
        name: rider.name,
        phone: rider.phone,
        vehicle: rider.vehicle,
        area: rider.area,
        address: rider.address,
        is_active: rider.is_active
      }
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'লগইনে সমস্যা হয়েছে' }, { status: 500 });
  }
}
