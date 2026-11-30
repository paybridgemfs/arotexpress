import { NextRequest, NextResponse } from 'next/server';
import { uploadImageBufferToDrive } from '../../../lib/gdrive';
import { authenticateToken } from '../../../lib/auth';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon'
]);

const MAX_ADMIN_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_PROFILE_UPLOAD_BYTES = 1 * 1024 * 1024; // 1MB

export async function POST(req: NextRequest) {
  const auth = await authenticateToken(req);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const user = auth.user as any;
  const isAdmin = user?.role === 'admin';

  try {
    const contentType = req.headers.get('content-type') || '';

    let buffer: Buffer;
    let fileName = `arot_${Date.now()}.jpg`;
    let mimeType = 'image/jpeg';
    let isProfilePic = false;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('image') || formData.get('file');
      const customName = formData.get('name') || formData.get('custom_name') || formData.get('fileName') || formData.get('product_name');

      if (!file || !(file instanceof Blob)) {
        return NextResponse.json({ error: 'কোনো ইমেজ ফাইল পাওয়া যায়নি' }, { status: 400 });
      }

      const rawFileName = (typeof customName === 'string' && customName.trim()) ? customName.trim() : ((file as any).name || `img_${Date.now()}`);
      fileName = rawFileName;
      mimeType = ((file as any).type || 'image/jpeg').toLowerCase();
      isProfilePic = formData.get('type') === 'profile';

      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
    } else {
      const body = await req.json().catch(() => ({}));
      const rawImage = body.image || body.base64;
      if (!rawImage || typeof rawImage !== 'string') {
        return NextResponse.json({ error: 'সঠিক ইমেজ ডাটা প্রদান করুন' }, { status: 400 });
      }

      let base64Data = rawImage;
      if (rawImage.includes('base64,')) {
        const parts = rawImage.split('base64,');
        const meta = parts[0].toLowerCase();
        base64Data = parts[1];
        if (meta.includes('image/png')) mimeType = 'image/png';
        else if (meta.includes('image/webp')) mimeType = 'image/webp';
        else if (meta.includes('image/gif')) mimeType = 'image/gif';
        else if (meta.includes('image/svg')) mimeType = 'image/svg+xml';
        else if (meta.includes('icon') || meta.includes('ico')) mimeType = 'image/x-icon';
        else if (meta.includes('image/jpeg') || meta.includes('image/jpg')) mimeType = 'image/jpeg';
        else mimeType = 'application/octet-stream';
      }

      const customName = body.name || body.custom_name || body.fileName || body.product_name;
      if (customName && typeof customName === 'string') {
        fileName = customName.trim();
      }
      isProfilePic = body.type === 'profile';
      buffer = Buffer.from(base64Data, 'base64');
    }

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return NextResponse.json({ error: 'শুধুমাত্র বৈধ ইমেজ ফাইল (JPG, PNG, WEBP, GIF, ICO, SVG) আপলোড করা যাবে।' }, { status: 400 });
    }

    if (!isAdmin) {
      if (!isProfilePic) {
        return NextResponse.json({ error: 'শুধুমাত্র অ্যাডমিন পণ্য ও সাইটের ছবি আপলোড করতে পারবেন।' }, { status: 403 });
      }
      if (mimeType === 'image/svg+xml') {
        return NextResponse.json({ error: 'প্রোফাইল ছবির জন্য SVG ফরম্যাট অনুমোদিত নয়।' }, { status: 400 });
      }
      if (buffer.length > MAX_PROFILE_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'প্রোফাইল ছবির সাইজ সর্বোচ্চ ১ মেগাবাইট (1MB) হতে পারবে।' }, { status: 400 });
      }
      fileName = `user_${user.id || 'member'}_profile_${Date.now()}`;
    } else if (buffer.length > MAX_ADMIN_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'ছবির সাইজ সর্বোচ্চ ১০ মেগাবাইট (10MB) হতে পারবে।' }, { status: 400 });
    }

    const uploadResult = await uploadImageBufferToDrive(buffer, fileName, mimeType);

    return NextResponse.json({
      success: true,
      url: uploadResult.url,
      display_url: uploadResult.display_url,
      thumb_url: uploadResult.url,
      delete_url: uploadResult.delete_url,
      file_id: uploadResult.file_id
    });
  } catch (err: any) {
    console.error('Error in GDrive upload route:', err);
    return NextResponse.json({ error: err.message || 'গুগল ড্রাইভে ছবি আপলোড করতে ব্যর্থ' }, { status: 500 });
  }
}
