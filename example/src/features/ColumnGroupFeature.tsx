import { memo, useMemo, useRef, useState } from "react";

import { CominsTable, type CominsColumnLayout, type CominsTableRef } from "../../../src";
import { ActionButton, FeatureControls } from "../components/FeatureControls";
import { FeatureSampleSection } from "../components/FeatureSampleSection";
import { Button } from "../components/ui/button";
import { MultiSelect } from "../components/ui/multi-select";
import {
  cloneGroupLayout,
  createHeaderGroupColumns,
  dynamicColumnOptions,
  headerColumnGroups,
} from "../fixtures/headerColumns";
import { createExampleRows, type PersonRow } from "../fixtures/people";
import { defineLocalizedText, usePlaygroundLocale } from "../i18n/playground-locale";

const messages = {
  richName: defineLocalizedText("name", "name"),
  richColumnAction: defineLocalizedText("Rich column label action", "Rich column label action"),
  action: defineLocalizedText("action", "action"),
  richGroupAction: defineLocalizedText("Rich group label action", "Rich group label action"),
  basicsDescription: defineLocalizedText("2Depth Header의 parent 이동, parent 리사이즈, Header 그룹 표시/숨김을 확인합니다.", "Move and resize parent headers and show or hide Header groups in a two-level Header."),
  basicsTitle: defineLocalizedText("Header 그룹 기본", "Header group basics"),
  showProfile: defineLocalizedText("Header 그룹 1 표시", "Show Header group 1"),
  showStatus: defineLocalizedText("Header 그룹 2 표시", "Show Header group 2"),
  reset: defineLocalizedText("초기화", "Reset"),
  richActionOutput: defineLocalizedText("Rich header label actions", "Rich header label actions"),
  richOrderOutput: defineLocalizedText("Rich header layout order", "Rich header layout order"),
  dynamicDescription: defineLocalizedText("SelectBox에서 선택한 자식 column id만 columns prop에 전달해 columnGroups normalize 결과를 확인합니다.", "Pass only child column IDs selected in the SelectBox to columns and inspect the normalized columnGroups result."),
  dynamicTitle: defineLocalizedText("Header 그룹 동적 표시", "Dynamic Header groups"),
  selectColumns: defineLocalizedText("컬럼 선택", "Select columns"),
} as const;

const groupLabels = headerColumnGroups.map((_, index) =>
  defineLocalizedText(`Header 그룹 ${index + 1}`, `Header Group ${index + 1}`),
);

const columnGroupRowTemplates = createExampleRows(30);

function createColumnGroupSample() {
  // Each table owns fresh rows, including after navigating away and back.
  return columnGroupRowTemplates.map(row => ({ ...row }));
}

const getExampleRowId = (row: PersonRow) => row.id;
const samplePagination = { pageIndex: 0, pageSize: 30 };
const sampleTheme = Object.freeze({ density: "compact" as const });
const draggableSampleRows = Object.freeze({ draggable: true });

const columnGroupIdByColumnId = new Map(
  headerColumnGroups.flatMap((group) => group.children.map((columnId) => [columnId, group.id] as const)),
);

export function ColumnGroupFeature() {
  const { text } = usePlaygroundLocale();
  const groupTableRef = useRef<CominsTableRef<PersonRow>>(null);
  const [groupRows, setGroupRows] = useState(createColumnGroupSample);
  const richHeaderFixture = useMemo(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("fixture") === "rich-header-label",
    [],
  );
  const [richLabelActions, setRichLabelActions] = useState({ column: 0, group: 0 });
  const groupColumns = useMemo(() => createHeaderGroupColumns(), []);
  const renderedGroupColumns = useMemo(
    () =>
      richHeaderFixture
        ? groupColumns.map((column) =>
            column.field === "name"
              ? {
                  ...column,
                  label: (
                    <span>
                      <span>{text(messages.richName)}</span>{" "}
                      <button
                        aria-label={text(messages.richColumnAction)}
                        onClick={() =>
                          setRichLabelActions((current) => ({ ...current, column: current.column + 1 }))
                        }
                        type="button"
                      >
                        {text(messages.action)}
                      </button>
                    </span>
                  ),
                }
              : column,
          )
        : groupColumns,
    [groupColumns, richHeaderFixture, text],
  );
  const localizedHeaderColumnGroups = useMemo(
    () => headerColumnGroups.map((group, index) => ({
      ...group,
      label: text(groupLabels[index]!),
    })),
    [text],
  );
  const renderedHeaderColumnGroups = useMemo(
    () =>
      richHeaderFixture
        ? localizedHeaderColumnGroups.map((group) =>
            group.id === "profile"
              ? {
                  ...group,
                  label: (
                    <span>
                      <span>{group.label}</span>{" "}
                      <button
                        aria-label={text(messages.richGroupAction)}
                        onClick={() =>
                          setRichLabelActions((current) => ({ ...current, group: current.group + 1 }))
                        }
                        type="button"
                      >
                        {text(messages.action)}
                      </button>
                    </span>
                  ),
                }
              : group,
          )
        : localizedHeaderColumnGroups,
    [localizedHeaderColumnGroups, richHeaderFixture],
  );
  const [groupLayout, setGroupLayout] = useState<CominsColumnLayout>(() => cloneGroupLayout());
  const profileGroupVisible = groupLayout.groups?.profile?.hidden !== true;
  const statusGroupVisible = groupLayout.groups?.status?.hidden !== true;

  const setGroupVisible = (groupId: string, visible: boolean) => {
    const nextLayout = {
      ...groupLayout,
      groups: {
        ...groupLayout.groups,
        [groupId]: { ...groupLayout.groups?.[groupId], hidden: !visible },
      },
    };
    setGroupLayout(nextLayout);
    groupTableRef.current?.setColumnLayout(nextLayout);
  };

  const resetGroupLayout = () => {
    const nextLayout = cloneGroupLayout();
    setGroupLayout(nextLayout);
    groupTableRef.current?.setColumnLayout(nextLayout);
  };

  return (
    <section className="feature-panel feature-panel--header">
      <div className="header-example-showcase">
        <section data-testid="header-example-groups">
          <FeatureSampleSection
            description={text(messages.basicsDescription)}
            id="header-groups"
            title={text(messages.basicsTitle)}
          >
            <FeatureControls
              options={
                <>
                  <Button aria-pressed={profileGroupVisible} onClick={() => setGroupVisible("profile", !profileGroupVisible)} variant="outline">
                    {text(messages.showProfile)}
                  </Button>
                  <Button aria-pressed={statusGroupVisible} onClick={() => setGroupVisible("status", !statusGroupVisible)} variant="outline">
                    {text(messages.showStatus)}
                  </Button>
                </>
              }
              actions={
                <ActionButton onClick={resetGroupLayout}>
                  {text(messages.reset)}
                </ActionButton>
              }
            />
            {richHeaderFixture ? (
              <>
                <output aria-label={text(messages.richActionOutput)}>
                  {`group:${richLabelActions.group},column:${richLabelActions.column}`}
                </output>
                <output aria-label={text(messages.richOrderOutput)}>
                  {groupLayout.order?.join(",")}
                </output>
              </>
            ) : null}
            <CominsTable
              className="example-table header-example-table"
              columnGroups={renderedHeaderColumnGroups}
              columns={renderedGroupColumns}
              data={groupRows}
              data-testid="header-groups-viewport"
              getRowId={getExampleRowId}
              onChangeColumnLayout={setGroupLayout}
              onChangeData={setGroupRows}
              pagination={samplePagination}
              ref={groupTableRef}
              rowProps={draggableSampleRows}
              theme={sampleTheme}
            />
          </FeatureSampleSection>
        </section>

        <DynamicColumnGroupSample
          groupColumns={groupColumns}
          localizedHeaderColumnGroups={localizedHeaderColumnGroups}
        />
      </div>
    </section>
  );
}

// 상단 헤더 동작이 독립적인 동적 컬럼 표와 선택 컨트롤을 다시 렌더링하지 않도록 한다.
const DynamicColumnGroupSample = memo(function DynamicColumnGroupSample({
  groupColumns,
  localizedHeaderColumnGroups,
}: {
  groupColumns: ReturnType<typeof createHeaderGroupColumns>;
  localizedHeaderColumnGroups: typeof headerColumnGroups;
}) {
  const { locale, text } = usePlaygroundLocale();
  const [dynamicRows] = useState(createColumnGroupSample);
  const [dynamicColumnIds, setDynamicColumnIds] = useState(() => dynamicColumnOptions.map((option) => option.value));
  const [dynamicVisibleGroupIds, setDynamicVisibleGroupIds] = useState(() =>
    headerColumnGroups.map((group) => group.id),
  );
  const dynamicColumns = useMemo(
    () =>
      groupColumns.filter((column) => {
        const columnId = String(column.id ?? column.field);
        const groupId = columnGroupIdByColumnId.get(columnId);

        return dynamicColumnIds.includes(columnId) && (!groupId || dynamicVisibleGroupIds.includes(groupId));
      }),
    [dynamicColumnIds, dynamicVisibleGroupIds, groupColumns],
  );
  const setDynamicGroupVisible = (groupId: string, visible: boolean) => {
    setDynamicVisibleGroupIds((current) =>
      visible ? [...new Set([...current, groupId])] : current.filter((currentId) => currentId !== groupId),
    );
  };

  return (
    <section data-testid="column-group-dynamic-columns">
      <FeatureSampleSection
        description={text(messages.dynamicDescription)}
        id="column-group-dynamic-columns"
        title={text(messages.dynamicTitle)}
      >
        <FeatureControls
          options={[
            <MultiSelect
              data-testid="column-group-column-select"
              key="columns"
              label={text(messages.selectColumns)}
              onChange={setDynamicColumnIds}
              options={dynamicColumnOptions}
              values={dynamicColumnIds}
            />,
            ...localizedHeaderColumnGroups.map((group) => (
              <Button
                aria-pressed={dynamicVisibleGroupIds.includes(group.id)}
                key={group.id}
                onClick={() => setDynamicGroupVisible(group.id, !dynamicVisibleGroupIds.includes(group.id))}
                variant="outline"
              >
                {locale === "ko" ? `${group.label} 표시` : `Show ${group.label}`}
              </Button>
            )),
          ]}
        />
        <section className="header-dynamic-grid" data-testid="dynamic-group-table">
          <CominsTable
            className="example-table header-example-table"
            columnGroups={localizedHeaderColumnGroups}
            columns={dynamicColumns}
            data={dynamicRows}
            data-testid="dynamic-group-viewport"
            getRowId={getExampleRowId}
            pagination={samplePagination}
            theme={sampleTheme}
          />
        </section>
      </FeatureSampleSection>
    </section>
  );
});
