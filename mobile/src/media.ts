import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

// Expo fetch reads actual bytes for each multipart file. A URI descriptor alone is not a Blob.
export function appendImage(form: FormData, field: string, asset: ImagePicker.ImagePickerAsset) {
  const file = new File(asset.uri);
  if (!file.exists || !file.size) throw new Error('Ảnh không còn trên thiết bị. Hãy chọn lại ảnh.');
  form.append(field, file);
}

export async function selectImage(camera: boolean, crop = false): Promise<ImagePicker.ImagePickerAsset | null> {
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Bạn có thể chọn ảnh từ thư viện hoặc bật quyền máy ảnh trong Cài đặt.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: .85, allowsEditing: crop };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  return prepareImage(result.assets[0]);
}

export async function catalogImage(url: string): Promise<ImagePicker.ImagePickerAsset> {
  if (!url.startsWith('https://')) throw new Error('Ảnh này chưa dùng được. Hãy chọn ảnh khác.');
  try {
    let path = await Image.getCachePathAsync(url);
    if (!path) {
      await Image.prefetch(url, 'disk');
      path = await Image.getCachePathAsync(url);
    }
    if (!path) throw new Error('Image unavailable');
    const uri = path.startsWith('file://') ? path : 'file://' + path;
    const image = await Image.loadAsync(uri);
    try {
      return await prepareImage({ uri, width: image.width, height: image.height, type: 'image' });
    } finally {
      image.release();
    }
  } catch {
    throw new Error('Chưa mở được ảnh sản phẩm. Hãy thử lại hoặc chọn ảnh khác.');
  }
}

async function prepareImage(asset: ImagePicker.ImagePickerAsset): Promise<ImagePicker.ImagePickerAsset> {
  const maxSide = 1280;
  const resize = asset.width >= asset.height
    ? { width: maxSide }
    : { height: maxSide };
  const image = await manipulateAsync(
    asset.uri,
    Math.max(asset.width, asset.height) > maxSide ? [{ resize }] : [],
    { compress: .76, format: SaveFormat.JPEG },
  );
  return { ...asset, uri: image.uri, width: image.width, height: image.height, fileName: 'muala.jpg', mimeType: 'image/jpeg' };
}
