export type SignInField = 'name' | 'email' | 'password';
export type FieldErrors = Partial<Record<SignInField, string>>;

export function fieldErrors(register: boolean, name: string, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (register && !name.trim()) errors.name = 'Hãy nhập họ và tên của bạn.';
  if (!email.trim()) errors.email = 'Hãy nhập địa chỉ email.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Kiểm tra lại địa chỉ email, ví dụ ban@example.com.';
  if (!password) errors.password = 'Hãy nhập mật khẩu.';
  else if (register && password.length < 6) errors.password = 'Mật khẩu cần ít nhất 6 ký tự.';
  return errors;
}
