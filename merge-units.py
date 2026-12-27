#!/usr/bin/env python3
"""把 data/stageN-units.json 合并进 data/courses.json"""
import json, sys, glob

main_path = 'data/courses.json'
main = json.load(open(main_path, encoding='utf-8'))
existing_ids = {u['id'] for u in main['units']}

merged = 0
for f in sorted(glob.glob('data/stage*-units.json')):
    units = json.load(open(f, encoding='utf-8'))
    for u in units:
        if u['id'] in existing_ids:
            print(f"跳过已存在的 {u['id']}")
            continue
        main['units'].append(u)
        existing_ids.add(u['id'])
        merged += 1
        print(f"合并 {u['id']} {u['title']}")

# 按 id 排序保持路径顺序
main['units'].sort(key=lambda u: u['id'])
json.dump(main, open(main_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(f"完成：新增 {merged} 个单元，共 {len(main['units'])} 个")
