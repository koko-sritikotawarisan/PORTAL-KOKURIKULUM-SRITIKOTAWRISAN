-- PILIHAN: Senarai unit CONTOH. Semak & ubah mengikut unit sebenar SRITI Kota Warisan
-- sebelum dijalankan. Unit juga boleh ditambah terus melalui aplikasi (tanpa kod).
insert into public.co_curriculum_units (category, name) values
  ('beruniform', 'Pengakap'),
  ('beruniform', 'Puteri Islam'),
  ('beruniform', 'Tunas Kadet Remaja Sekolah'),
  ('kelab_persatuan', 'Kelab Bahasa Arab'),
  ('kelab_persatuan', 'Kelab Sains dan Matematik'),
  ('sukan_permainan', 'Bola Sepak'),
  ('sukan_permainan', 'Bola Jaring'),
  ('sukan_permainan', 'Badminton'),
  ('mais', 'Tilawah Al-Quran'),
  ('mais', 'Nasyid')
on conflict (category, name) do nothing;
