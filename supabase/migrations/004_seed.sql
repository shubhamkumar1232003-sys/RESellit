-- RESellit — Initial Seed Data (INR Default, Clean CMS Defaults)

INSERT INTO public.categories (slug, name, description, icon_name, sort_order) VALUES
  ('books', 'Books', 'Textbooks, reference manuals, competitive prep guides, and novels.', 'BookOpen', 1),
  ('electronics', 'Electronics', 'Laptops, monitors, tablets, calculators, and lab instruments.', 'Cpu', 2),
  ('notes', 'Notes', 'Curated handwritten lecture notebooks, solved problem sets, and formula sheets.', 'FileText', 3),
  ('accessories', 'Accessories', 'Headphones, keyboards, backpacks, laptop sleeves, and desk gear.', 'Headphones', 4),
  ('hostel-essentials', 'Hostel Essentials', 'Study lamps, electric kettles, organizers, chairs, and room upgrades.', 'Home', 5),
  ('sports', 'Sports', 'Rackets, cycles, dumbbells, running gear, and tournament kits.', 'Trophy', 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.website_settings (id, default_currency, college_info, contact_email, social_github, social_linkedin)
VALUES (
  1,
  'INR',
  'Built for Indian College Campuses',
  'shubhamkumar1232003@gmail.com',
  'https://github.com/shubhamkumar1232003-sys',
  'https://www.linkedin.com/in/shubham-kumar-bb24a1326'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.homepage_content (id, trust_items)
VALUES (
  1,
  '[
    {"title":"Student-focused marketplace","desc":"Listings highlight campus name, pickup location, and semester relevance."},
    {"title":"Transparent product info","desc":"Standardized condition grades from New to Fair plus original MRP comparison."},
    {"title":"Private seller messaging","desc":"Phone numbers and email stay hidden unless a seller chooses to share them."},
    {"title":"Community reporting","desc":"Report suspicious items or users directly for server-verified admin moderation."}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.about_content (id, description, mission, vision, story, why_resellit, benefits)
VALUES (
  1,
  'Every semester, valuable textbooks, laptops, desk lamps, handwritten notes, and sports kits sit unused in hostel rooms while incoming students buy them brand new at full price.',
  'To make essential academic and hostel gear affordable, accessible, and sustainable for every college student in India.',
  'A connected campus network where nothing useful goes to waste and every student trades with total confidence.',
  'RESellit started with a simple hostel-corridor problem: graduating seniors needed fast buyers and freshers needed fair prices without shady online listings.',
  'Zero commission fees, campus-verified profiles, INR-native pricing, and private built-in chat keep deals fast and safe.',
  '[
    {"title":"Zero Listing Fees","body":"Students keep 100% of every sale made directly with peers on campus."},
    {"title":"Privacy by Default","body":"Phone numbers and email addresses remain hidden unless you opt in to share them."},
    {"title":"Verified Moderation","body":"Community reporting connects directly to server-enforced admin moderation."}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faqs (question, answer, sort_order) VALUES
  ('How do I complete a purchase safely?', 'Message the seller inside RESellit first, then meet in a busy campus space (library plaza, student union, or hostel lobby) to inspect the item before paying.', 1),
  ('Are demo listings real products?', 'Sample seed listings are labeled Demo Listing so you can distinguish starter catalog items from live student submissions.', 2),
  ('How is my phone number protected?', 'By default your phone number and email are hidden on listings. You can opt in per listing and toggle visibility in your dashboard profile.', 3),
  ('How do I report a suspicious item or user?', 'Use the Report listing button on any product detail page or the flag icon inside any chat thread.', 4);
