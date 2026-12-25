import { useMemo } from "react";
import Select from "react-select";
import useGet from "@/hooks/useGet";
import { SELECT_STYLES } from "./parts/formKit";

const ExamSessionCourseFields = ({
  categoryId,
  subCategoryId,
  courseId,
  onChange,
}) => {
  const {
    data: categoriesResponse,
    loading: categoriesLoading,
    error: categoriesError,
  } = useGet("/api/admin/session/select/category");
  const {
    data: subCategoriesResponse,
    loading: subCategoriesLoading,
    error: subCategoriesError,
  } = useGet(
    categoryId
      ? `/api/admin/session/select/sub-category?categoryId=${categoryId}`
      : "",
  );
  // a category with no sub-categories: its courses are listed straight away (Subcategory is hidden)
  const subsKnown = !!categoryId && !subCategoriesLoading && !subCategoriesError && !!subCategoriesResponse;
  const noSubs = subsKnown && (subCategoriesResponse?.data?.subCategories || []).length === 0;
  const courseCategory = subCategoryId || (noSubs ? categoryId : "");
  const {
    data: coursesResponse,
    loading: coursesLoading,
    error: coursesError,
  } = useGet(
    courseCategory ? `/api/admin/session/select/course/${courseCategory}` : "",
  );

  const categoryOptions = useMemo(
    () =>
      (categoriesResponse?.data?.categories || []).map((category) => ({
        value: category.id,
        label: category.name,
      })),
    [categoriesResponse],
  );
  const subCategoryOptions = useMemo(
    () =>
      (subCategoriesResponse?.data?.subCategories || []).map(
        (subCategory) => ({
          value: subCategory.id,
          label: subCategory.name,
        }),
      ),
    [subCategoriesResponse],
  );
  const courseOptions = useMemo(
    () =>
      (coursesResponse?.data?.courses || []).map((course) => ({
        value: course.id,
        label: course.name,
      })),
    [coursesResponse],
  );

  return (
    <div className={`grid grid-cols-1 ${noSubs ? "md:grid-cols-2" : "md:grid-cols-3"} gap-4`}>
      <div>
        <label className="a-lbl-f">Category</label>
        <Select
          options={categoryOptions}
          value={
            categoryOptions.find(
              (option) => String(option.value) === String(categoryId),
            ) || null
          }
          onChange={(option) =>
            onChange("examCategoryId", option?.value || "")
          }
          isLoading={categoriesLoading}
          isDisabled={categoriesLoading || Boolean(categoriesError)}
          isClearable
          placeholder="Select category…"
          styles={SELECT_STYLES}
        />
        {categoriesError && (
          <p className="text-xs font-semibold text-red-600 mt-1">Could not load categories.</p>
        )}
      </div>

      {!noSubs && <div>
        <label className="a-lbl-f">Subcategory</label>
        <Select
          options={subCategoryOptions}
          value={
            subCategoryOptions.find(
              (option) => String(option.value) === String(subCategoryId),
            ) || null
          }
          onChange={(option) =>
            onChange("examSubCategoryId", option?.value || "")
          }
          isLoading={subCategoriesLoading}
          isDisabled={
            !categoryId || subCategoriesLoading || Boolean(subCategoriesError)
          }
          isClearable
          placeholder="Select subcategory…"
          styles={SELECT_STYLES}
        />
        {subCategoriesError && (
          <p className="text-xs font-semibold text-red-600 mt-1">Could not load subcategories.</p>
        )}
      </div>}

      <div>
        <label className="a-lbl-f">Course</label>
        <Select
          options={courseOptions}
          value={
            courseOptions.find(
              (option) => String(option.value) === String(courseId),
            ) || null
          }
          onChange={(option) => onChange("examCourseId", option?.value || "")}
          isLoading={coursesLoading}
          isDisabled={!courseCategory || coursesLoading || Boolean(coursesError)}
          isClearable
          placeholder="Select course…"
          styles={SELECT_STYLES}
        />
        {coursesError && (
          <p className="text-xs font-semibold text-red-600 mt-1">Could not load courses.</p>
        )}
      </div>
    </div>
  );
};

export default ExamSessionCourseFields;
