/**
 * cpm.js — Critical Path Method (CPM) calculation.
 *
 * Pure logic with no DOM or browser dependencies, so the same file works
 * in the browser (window.CPM) and in Node.js tests (module.exports).
 *
 * Input task shape:
 *   { id: "A", name: "土方开挖", duration: 3, predecessors: [] }
 *   { id: "B", name: "基础施工", duration: 2, predecessors: ["A"] }
 *
 * All times are in the same unit as `duration` (usually days).
 * ES = earliest start, EF = earliest finish,
 * LS = latest start,   LF = latest finish,
 * totalFloat = LS - ES (how much a task can slip without delaying the project).
 */
(function (global) {
  "use strict";

  var EPSILON = 1e-9;

  function fail(message) {
    throw new Error(message);
  }

  function normalizeTasks(tasks) {
    if (!Array.isArray(tasks) || tasks.length === 0) {
      fail("至少需要一项工作。");
    }

    var byId = new Map();
    var normalized = tasks.map(function (task, index) {
      if (!task || typeof task !== "object") {
        fail("第 " + (index + 1) + " 项工作格式不正确。");
      }
      var id = String(task.id == null ? "" : task.id).trim();
      if (!id) {
        fail("第 " + (index + 1) + " 项工作缺少编号。");
      }
      if (byId.has(id)) {
        fail("工作编号重复：" + id + "。请为每项工作使用唯一编号。");
      }
      var duration = Number(task.duration);
      if (!Number.isFinite(duration) || duration < 0) {
        fail("工作 " + id + " 的持续时间必须是大于或等于 0 的数字。");
      }
      var rawPreds = task.predecessors == null ? [] : task.predecessors;
      if (!Array.isArray(rawPreds)) {
        fail("工作 " + id + " 的紧前工作必须是编号数组。");
      }
      var predecessors = [];
      rawPreds.forEach(function (pred) {
        var predId = String(pred).trim();
        if (!predId) return;
        if (predId === id) {
          fail("工作 " + id + " 不能把自己设为紧前工作。");
        }
        if (predecessors.indexOf(predId) === -1) predecessors.push(predId);
      });

      var item = {
        id: id,
        name: String(task.name == null ? id : task.name).trim() || id,
        duration: duration,
        predecessors: predecessors,
        successors: [],
      };
      byId.set(id, item);
      return item;
    });

    normalized.forEach(function (task) {
      task.predecessors.forEach(function (predId) {
        var pred = byId.get(predId);
        if (!pred) {
          fail(
            "工作 " + task.id + " 的紧前工作 " + predId +
              " 不存在，请检查编号是否写错。"
          );
        }
        pred.successors.push(task.id);
      });
    });

    return { tasks: normalized, byId: byId };
  }

  /** Kahn topological sort; throws a readable error when a cycle exists. */
  function topologicalOrder(tasks, byId) {
    var indegree = new Map();
    tasks.forEach(function (task) {
      indegree.set(task.id, task.predecessors.length);
    });
    var queue = tasks
      .filter(function (task) { return indegree.get(task.id) === 0; })
      .map(function (task) { return task.id; });
    var order = [];

    while (queue.length > 0) {
      var id = queue.shift();
      order.push(byId.get(id));
      byId.get(id).successors.forEach(function (succId) {
        indegree.set(succId, indegree.get(succId) - 1);
        if (indegree.get(succId) === 0) queue.push(succId);
      });
    }

    if (order.length !== tasks.length) {
      var stuck = tasks
        .filter(function (task) { return indegree.get(task.id) > 0; })
        .map(function (task) { return task.id; });
      fail(
        "紧前关系存在循环，涉及工作：" + stuck.join("、") +
          "。请检查这些工作的紧前编号，网络图不能成环。"
      );
    }
    return order;
  }

  /** Reconstruct one critical path (there may be several). */
  function findCriticalPath(tasks, byId, totalDuration) {
    var ends = tasks.filter(function (task) {
      return task.critical && Math.abs(task.ef - totalDuration) < EPSILON;
    });
    if (ends.length === 0) return [];

    // Depth-first search backwards along tight critical edges.
    function walk(task, path) {
      if (Math.abs(task.es) < EPSILON && task.predecessors.length === 0) {
        return [task.id].concat(path);
      }
      for (var i = 0; i < task.predecessors.length; i++) {
        var pred = byId.get(task.predecessors[i]);
        if (pred.critical && Math.abs(pred.ef - task.es) < EPSILON) {
          var found = walk(pred, [task.id].concat(path));
          if (found) return found;
        }
      }
      return null;
    }

    for (var i = 0; i < ends.length; i++) {
      var result = walk(ends[i], []);
      if (result) return result;
    }
    // Fallback: list critical tasks in start-time order.
    return tasks
      .filter(function (task) { return task.critical; })
      .sort(function (a, b) { return a.es - b.es; })
      .map(function (task) { return task.id; });
  }

  /**
   * Compute CPM times for a list of tasks.
   * @returns {{tasks: Array, totalDuration: number,
   *            criticalPath: string[], criticalTaskIds: string[]}}
   * Each returned task carries es/ef/ls/lf/totalFloat/critical.
   */
  function computeCPM(inputTasks) {
    var normalized = normalizeTasks(inputTasks);
    var tasks = normalized.tasks;
    var byId = normalized.byId;
    var order = topologicalOrder(tasks, byId);

    // Forward pass.
    order.forEach(function (task) {
      task.es = task.predecessors.reduce(function (max, predId) {
        return Math.max(max, byId.get(predId).ef);
      }, 0);
      task.ef = task.es + task.duration;
    });

    var totalDuration = tasks.reduce(function (max, task) {
      return Math.max(max, task.ef);
    }, 0);

    // Backward pass.
    order.slice().reverse().forEach(function (task) {
      task.lf = task.successors.length === 0
        ? totalDuration
        : task.successors.reduce(function (min, succId) {
            return Math.min(min, byId.get(succId).ls);
          }, Infinity);
      task.ls = task.lf - task.duration;
      task.totalFloat = task.ls - task.es;
      task.critical = Math.abs(task.totalFloat) < EPSILON;
    });

    var resultTasks = tasks.map(function (task) {
      return {
        id: task.id,
        name: task.name,
        duration: task.duration,
        predecessors: task.predecessors.slice(),
        successors: task.successors.slice(),
        es: task.es,
        ef: task.ef,
        ls: task.ls,
        lf: task.lf,
        totalFloat: task.totalFloat,
        critical: task.critical,
      };
    });

    return {
      tasks: resultTasks,
      totalDuration: totalDuration,
      criticalPath: findCriticalPath(tasks, byId, totalDuration),
      criticalTaskIds: resultTasks
        .filter(function (task) { return task.critical; })
        .map(function (task) { return task.id; }),
    };
  }

  var api = { computeCPM: computeCPM };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.CPM = api;
})(typeof window !== "undefined" ? window : globalThis);
