import React, { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import useGet from "@/hooks/useGet";
import usePut from "@/hooks/usePut";
import { CatalogForm, FormSkeleton } from "../parts/catalog";
import Errorpage from "@/components/Errorpage";

const EditCategory = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  const {
    data: categoriesRes,
    loading: loadingCats,
    error,
  } = useGet("/api/admin/category");
  const {
    data: categoryRes,
    loading: loadingOne,
    error: errorOne,
  } = useGet(`/api/admin/category/${id}`);
  const { putData, loading: saving } = usePut(`/api/admin/category/${id}`);

  // كل الـ Categories ما عدا الحالية (عشان ما ينفعش تختار نفسها Parent)
  // "None" makes it a main category. Its own sub-categories (at any depth) can't be its parent.
  const parentOptions = useMemo(() => {
    const list = categoriesRes?.data?.data || [];
    const below = new Set([id]);
    for (let grew = true; grew;) {
      grew = false;
      list.forEach((c) => { if (c.parentCategoryId && below.has(c.parentCategoryId) && !below.has(c.id)) { below.add(c.id); grew = true; } });
    }
    return [
      { value: "", label: "None — main category (no parent)" },
      ...list.filter((cat) => !below.has(cat.id)).map((cat) => ({ value: cat.id, label: cat.name })),
    ];
  }, [categoriesRes, id]);

  const fields = useMemo(
    () => [
      {
        name: "name",
        label: "Category Name",
        type: "text",
        required: true,
        placeholder: "Enter category name",
        section: "General Information",
      },
      {
        name: "description",
        label: "Description",
        type: "text",
        placeholder: "Optional description",
        section: "General Information",
      },
      {
        name: "parentCategoryId",
        label: "Parent Category (Optional)",
        type: "select",
        options: parentOptions,
        clearable: true,
        placeholder: "None — main category (no parent)",
        section: "General Information",
        helperText: "Choose None (or clear it with ×) to make this a main category",
      },
      {
        name: "image",
        label: "Category Image (Optional)",
        type: "file",
        section: "General Information",
      },
    ],
    [parentOptions],
  );

  // تحويل File إلى Base64
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const onSave = async (formData) => {
    if (!formData.name?.trim()) {
      toast.error("Category name is required");
      return;
    }

    let imageBase64 = null;

    // لو المستخدم رفع صورة جديدة
    if (formData.image instanceof File) {
      imageBase64 = await fileToBase64(formData.image);
    }
    // لو فيه صورة قديمة (جايه string من initialData)
    else if (
      typeof formData.image === "string" &&
      formData.image.startsWith("data:")
    ) {
      imageBase64 = formData.image;
    }

    const payload = {
      name: formData.name,
      description: formData.description || "",
      image: imageBase64,
      parentCategoryId: formData.parentCategoryId || null,
    };

    await putData(
      payload,
      `/api/admin/category/${id}`,
      "Category updated successfully",
    );
    navigate("/admin/courses/categories/manage");
  };

  if (loadingCats || loadingOne) {
    return <FormSkeleton />;
  }

  if (error || errorOne) {
    return <Errorpage />;
  }

  const category = categoryRes?.data?.data;

  return (
    <CatalogForm
      crumbs={[
        { label: "Courses & content", to: "/admin/courses/categories" }, { label: "Categories", to: "/admin/courses/categories/manage" },
        { label: category?.name ? `Edit ${category.name}` : "Edit category" },
      ]}
      title="Edit Category"
      fields={fields}
      onSave={onSave}
      onCancel={() => navigate("/admin/courses/categories/manage")}
      initialData={{
        name: category?.name || "",
        description: category?.description || "",
        parentCategoryId: category?.parentCategoryId || "",
        image: category?.image || "",
      }}
    />
  );
};

export default EditCategory;
