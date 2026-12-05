GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;

-- Clean up duplicate/empty categories
DELETE FROM public.categories WHERE slug IN ('bags','wearables','home-decor','accessories')
  AND id NOT IN (SELECT DISTINCT category_id FROM public.products WHERE category_id IS NOT NULL);